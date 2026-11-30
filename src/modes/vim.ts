/**
 * Vim Mode Listener
 * For editors with VSCodeVim extension
 * Handles ESC → force English, Insert/Normal mode detection
 */

import * as vscode from 'vscode';
import { IModeListener, ModeContext } from '../core/types';
import { LogSink } from '../infra/logger';

/**
 * Insert → Normal 判定：Line（Insert）→ Block（Normal）。
 *
 * selectionChange 与 optionsChange 两条路径共用本函数。此前这两处的判定各自内联，
 * 改一处忘另一处就是 bug —— 收敛到这里是本次拆分的核心动机，不只是为了满足行数门禁。
 */
function isLineToBlock(
    prev: vscode.TextEditorCursorStyle | undefined,
    curr: vscode.TextEditorCursorStyle | undefined,
): boolean {
    return prev === vscode.TextEditorCursorStyle.Line
        && curr === vscode.TextEditorCursorStyle.Block;
}

/** Normal → Insert 判定：Block（Normal）→ Line（Insert），与 isLineToBlock 对称 */
function isBlockToLine(
    prev: vscode.TextEditorCursorStyle | undefined,
    curr: vscode.TextEditorCursorStyle | undefined,
): boolean {
    return prev === vscode.TextEditorCursorStyle.Block
        && curr === vscode.TextEditorCursorStyle.Line;
}

export class VimModeListener implements IModeListener {
    readonly name = 'vim';
    private lastCursorStyle: vscode.TextEditorCursorStyle | undefined;
    private modeDetectionTimer: NodeJS.Timeout | null = null;
    private logger: LogSink;

    constructor(logger: LogSink) {
        this.logger = logger;
    }

    register(ctx: ModeContext): vscode.Disposable[] {
        const disposables: vscode.Disposable[] = [];

        // 保证无论模式切换还是 deactivate，40ms 的 cursorStyle 探测定时器都能被清理
        // （扩展只 dispose() 本数组，从不调用 listener.dispose()，故必须在此登记）
        disposables.push({ dispose: () => this.stopModeDetection() });

        disposables.push(this.registerEscapeCommand(ctx));
        disposables.push(this.initCursorStyleAndEditorChange(ctx));
        disposables.push(this.registerSelectionChange(ctx));
        disposables.push(this.registerDocumentChange(ctx));
        disposables.push(this.registerOptionsChange(ctx));

        return disposables;
    }

    /** ESC hijack: force English + forward to Vim */
    private registerEscapeCommand(ctx: ModeContext): vscode.Disposable {
        return vscode.commands.registerCommand('auto-ime.escape', () => {
            ctx.forceEnglish();
            vscode.commands.executeCommand('extension.vim_escape');
        });
    }

    /** 初始化 cursorStyle（若初始为 Normal 则启动探测），并注册编辑器切换监听 */
    private initCursorStyleAndEditorChange(ctx: ModeContext): vscode.Disposable {
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor) {
            this.lastCursorStyle = activeEditor.options.cursorStyle;
            if (this.lastCursorStyle !== vscode.TextEditorCursorStyle.Line) {
                this.startModeDetection(ctx);
            }
        }

        // Editor change: track cursor style
        return vscode.window.onDidChangeActiveTextEditor((editor) => {
            if (editor) {
                this.lastCursorStyle = editor.options.cursorStyle;
                if (this.lastCursorStyle !== vscode.TextEditorCursorStyle.Line) {
                    this.startModeDetection(ctx);
                } else {
                    this.stopModeDetection();
                }
            }
        });
    }

    /** Selection change: detect Insert → Normal, analyze in Insert mode */
    private registerSelectionChange(ctx: ModeContext): vscode.Disposable {
        return vscode.window.onDidChangeTextEditorSelection((e) => {
            if (!e.textEditor.document) return;

            const currentCursorStyle = e.textEditor.options.cursorStyle;

            // Detect Insert → Normal: force English
            if (isLineToBlock(this.lastCursorStyle, currentCursorStyle)) {
                this.onInsertToNormal(ctx);
            }
            // 注意：这里必须无条件赋值（含 Block→Block），与 optionsChange 的赋值位置不同
            this.lastCursorStyle = currentCursorStyle;

            // Only analyze in Insert mode
            if (!this.isInInsertMode(e.textEditor)) return;
            this.stopModeDetection();
            ctx.analyzeAndSwitch(e.textEditor);
        });
    }

    /** Document change: only in Insert mode */
    private registerDocumentChange(ctx: ModeContext): vscode.Disposable {
        return vscode.workspace.onDidChangeTextDocument((e) => {
            const editor = vscode.window.activeTextEditor;
            if (!editor || editor.document !== e.document) return;
            if (!this.isInInsertMode(editor)) return;
            ctx.analyzeAndSwitch(editor);
        });
    }

    /** Cursor style change: detect Normal → Insert / Insert → Normal */
    private registerOptionsChange(ctx: ModeContext): vscode.Disposable {
        return vscode.window.onDidChangeTextEditorOptions((e) => {
            const currentCursor = e.textEditor.options.cursorStyle;
            if (isBlockToLine(this.lastCursorStyle, currentCursor)) {
                // Normal → Insert
                this.stopModeDetection();
                this.lastCursorStyle = currentCursor;
                ctx.analyzeAndSwitch(e.textEditor);
            } else if (isLineToBlock(this.lastCursorStyle, currentCursor)) {
                // Insert → Normal
                this.onInsertToNormal(ctx);
                this.lastCursorStyle = currentCursor;
            }
            // 注意：与 selectionChange 不同，这里只在命中分支内赋值，Block→Block 不写 lastCursorStyle
        });
    }

    dispose(): void {
        this.stopModeDetection();
    }

    // ========== Private ==========

    isInInsertMode(editor: vscode.TextEditor): boolean {
        return editor.options.cursorStyle === vscode.TextEditorCursorStyle.Line;
    }

    /**
     * Insert → Normal 转换的唯一入口：强制切英文并启动模式探测。
     * selectionChange 与 optionsChange 两条路径都用它，避免重复的 forceEnglish + startModeDetection。
     */
    private onInsertToNormal(ctx: ModeContext): void {
        ctx.forceEnglish();
        this.startModeDetection(ctx);
    }

    private startModeDetection(ctx: ModeContext): void {
        if (this.modeDetectionTimer) return;
        this.checkModeChange(ctx);
        // 主检测依赖 onDidChangeTextEditorOptions 事件；此处仅作兵底轮询（进入 Normal
        // 后监视游标样式是否回到 Insert），40ms 已足够及时且比旧 20ms 省一半开销
        this.modeDetectionTimer = setInterval(() => this.checkModeChange(ctx), 40);
    }

    private stopModeDetection(): void {
        if (this.modeDetectionTimer) {
            clearInterval(this.modeDetectionTimer);
            this.modeDetectionTimer = null;
        }
    }

    private checkModeChange(ctx: ModeContext): void {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;
        if (editor.options.cursorStyle === vscode.TextEditorCursorStyle.Line) {
            this.stopModeDetection();
            this.lastCursorStyle = editor.options.cursorStyle;
            ctx.analyzeAndSwitch(editor);
        }
    }
}
