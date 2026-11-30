/**
 * Single Keyboard Strategy (Windows)
 *
 * Switches Chinese/English *inside* one IME when no English keyboard layout is
 * installed (or when the user forces it via `auto-ime.windows.strategy`).
 *
 * HOW IT ACTUALLY WORKS (verified on Windows 11 26200):
 * ------------------------------------------------------------------
 * The original plan was to write TSF compartment
 * `GUID_COMPARTMENT_KEYBOARD_OPENCLOSE` from the extension host. That does NOT
 * work: the IME open/close state is *thread/application-scoped*, and the
 * extension host is a separate process from the editor renderer where text
 * input happens. Writing the compartment from another process changes the
 * value but the focused app's IME ignores it (empirically confirmed — typed
 * text still composes Chinese after writing "0").
 *
 * For TSF-only apps (VS Code / Electron) `ImmGetContext` returns 0, so IMM32
 * can neither read nor write the state either.
 *
 * The only reliable cross-process way to flip 中/英 is to let the IME flip
 * itself: inject the IME's own toggle hotkey (Shift, or Ctrl+Space) into the
 * focused window via keybd_event. Verified both directions (zh→en→zh).
 *
 * TRADE-OFFS (honest):
 *   - It is a *toggle*, not an absolute set. We track the target state
 *     internally (`targetMode`) and only toggle when it differs.
 *   - There is no reliable cross-process READ, so a manual switch the user
 *     makes with the mouse/keyboard can drift from our tracked state.
 */
import { SwitchResult } from '../../core/types';
import { LogSink } from '../../infra/logger';
import { sendImeToggle, ToggleKey } from '../../win32/ime-ffi';

export class SingleKeyboardStrategy {
    /** TSF-only 宿主（VS Code / Electron）没有跨进程读取手段，外部切换不可观察 */
    readonly observesExternalSwitches = false;

    private logger: LogSink;
    private toggleKey: ToggleKey;
    private targetMode: 'zh' | 'en' | null = null;
    /** 重校准已受理、等待下一次注入确认；只有真的注入过才计入 driftCorrections */
    private pendingRecalibration = false;
    /** 因重校准而真实注入的次数。0 表示从未发生，供状态栏与日志观测 */
    private driftCorrections = 0;

    constructor(logger: LogSink, toggleKey: ToggleKey = 'shift') {
        this.logger = logger;
        this.toggleKey = toggleKey;
    }

    queryMode(): 'zh' | 'en' {
        return this.targetMode ?? 'en';
    }

    /** 内部跟踪是否处于「未知」。null 与 'en' 在 queryMode 上不可区分，需单独观测 */
    isUncalibrated(): boolean {
        return this.targetMode === null;
    }

    /** 因重校准而真实注入的累计次数 */
    getDriftCorrections(): number {
        return this.driftCorrections;
    }

    /**
     * 显式重校准：把内部跟踪置为「未知」，下一次 apply() 必定真注入。
     * 只用于用户主动怀疑漂移时；不参与任何自动路径。
     *
     * 注意：这里不累加 driftCorrections。计数只在重校准后真的发生一次注入时才增加
     * （见 apply），否则用户点一次命令就 +1，日志虚高、会被误判为漂移频繁。
     */
    recalibrate(): void {
        const was = this.targetMode;
        this.targetMode = null;
        this.pendingRecalibration = true;
        this.logger.info(
            `[SingleKB] recalibrate: tracked "${was ?? 'unknown'}" → unknown (next apply will inject)`
        );
    }

    switchToEnglish(): SwitchResult {
        return this.apply('en');
    }

    switchToChinese(): SwitchResult {
        return this.apply('zh');
    }

    /**
     * No-op: there is no reliable cross-process read for a TSF-only app, so we
     * cannot observe manual user switches. State remains tracked internally.
     */
    syncState(): void {
        this.logger.debug('[SingleKB] syncState: no cross-process read available, state stays tracked');
    }

    // ============ Private ============

    private apply(mode: 'zh' | 'en'): SwitchResult {
        if (this.targetMode === mode) {
            return { success: true, method: 'skip' };
        }

        const t0 = Date.now();
        try {
            sendImeToggle(this.toggleKey, this.logger);
        } catch (e) {
            // Never throw into the cursor-move hot path (debounce 10-60ms).
            this.logger.error(`[SingleKB] toggle failed: ${e}`);
            return { success: false, method: 'none', elapsedMs: Date.now() - t0 };
        }

        // Optimistically track the requested state. The toggle is injected
        // synchronously; the IME flips it in the background.
        this.targetMode = mode;

        // 只在“重校准后的第一次真实注入”计入漂移纠正，避免计数虚高。
        if (this.pendingRecalibration) {
            this.pendingRecalibration = false;
            this.driftCorrections++;
            this.logger.info(
                `[SingleKB] drift corrected: injected ${this.toggleKey} to reach ${mode} (total ${this.driftCorrections})`
            );
        }

        this.logger.debug(`[SingleKB] toggled to ${mode} via ${this.toggleKey}`);
        return { success: true, method: 'toggle', elapsedMs: Date.now() - t0 };
    }
}
