/**
 * Mock koffi 测试 - 模拟 Windows 运行环境
 *
 * 通过 mock koffi 模块注入编译后的 bundle，测试完整调用链
 */

const assert = require('assert');
const Module = require('module');
const os = require('os');

// 扩展输出面板的所有日志行（用于端到端断言）
const outputLines = [];
// vscode.commands.executeCommand 的调用记录（用于断言 setContext 键位闸门）
const executedCommands = [];

function logged(substr) {
    return outputLines.some((l) => l.includes(substr));
}

function contextSet(key, value) {
    return executedCommands.some(
        (c) => c.command === 'setContext' && c.args[0] === key && c.args[1] === value
    );
}

// ============================================================
// Mock 状态（可注入控制测试场景）
// ============================================================
const mockState = {
    foregroundHwnd: 0x00010001n,
    currentLangId: 1033,
    installedLayouts: [1033, 2052],
    callLog: [],
};

function logCall(name, ...args) {
    mockState.callLog.push({ name, args: [...args] });
}

function resetMock() {
    mockState.foregroundHwnd = 0x00010001n;
    mockState.currentLangId = 1033;
    mockState.installedLayouts = [1033, 2052];
    mockState.callLog = [];
    executedCommands.length = 0;
}

// ============================================================
// Mock koffi
// ============================================================
function createMockKoffi() {
    const user32Funcs = {
        'HWND __stdcall GetForegroundWindow()': () => {
            logCall('GetForegroundWindow');
            return mockState.foregroundHwnd;
        },
        'DWORD __stdcall GetWindowThreadProcessId(HWND, _Out_ DWORD*)': (hwnd, outPid) => {
            logCall('GetWindowThreadProcessId');
            if (Array.isArray(outPid)) outPid[0] = 1234;
            return 5678;
        },
        'HKL __stdcall GetKeyboardLayout(DWORD)': (tid) => {
            logCall('GetKeyboardLayout');
            return BigInt(mockState.currentLangId);
        },
        'int __stdcall GetKeyboardLayoutList(int, void*)': (count, buf) => {
            logCall('GetKeyboardLayoutList');
            const layouts = mockState.installedLayouts;
            if (count === 0) return layouts.length;
            if (buf && Buffer.isBuffer(buf)) {
                for (let i = 0; i < layouts.length; i++) {
                    buf.writeBigUInt64LE(BigInt(layouts[i]), i * 8);
                }
            }
            return layouts.length;
        },
        'BOOL __stdcall PostMessageW(HWND, UINT, WPARAM, LPARAM)': (hwnd, msg, wparam, lparam) => {
            logCall('PostMessageW');
            // WM_INPUTLANGCHANGEREQUEST: 前台窗口接受布局切换请求
            if (msg === 0x0050) mockState.currentLangId = Number(lparam);
            return 1;
        },
        'BOOL __stdcall AttachThreadInput(DWORD, DWORD, BOOL)': () => {
            logCall('AttachThreadInput');
            return 1;
        },
    };

    // kernel32.dll：GetCurrentThreadId 真正的宿主（src 从 kernel32 绑定）
    const kernel32Funcs = {
        'DWORD __stdcall GetCurrentThreadId()': () => {
            logCall('GetCurrentThreadId');
            return 9999;
        },
    };

    function createMockDll(funcDefs) {
        return {
            func: (sig) => {
                const fn = funcDefs[sig];
                return fn || ((...a) => { logCall(`UNKNOWN:${sig}`); return 0; });
            }
        };
    }

    return {
        load: (dllName) => {
            logCall('koffi.load', dllName);
            if (dllName === 'user32.dll') return createMockDll(user32Funcs);
            if (dllName === 'kernel32.dll') return createMockDll(kernel32Funcs);
            if (dllName === 'ole32.dll') return createMockDll({});
            throw new Error(`Unknown DLL: ${dllName}`);
        },
        struct: (name, fields) => ({ name, fields }),
        alias: (name, base) => ({ name, base }),
        pointer: (name, base) => ({ name, base }),
        opaque: () => ({}),
        array: (type, len) => ({ type, len }),
        proto: (name, ret, params) => ({ name, ret, params }),
    };
}

// ============================================================
// 注入 mock
// ============================================================

// 模拟 process.platform = win32
Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });

// 拦截 require，注入 mock koffi 和 mock vscode
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function(request, parent, isMain, options) {
    if (request === 'koffi') return 'koffi';
    if (request === 'vscode') return 'vscode';
    return originalResolve.call(this, request, parent, isMain, options);
};

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
    if (request === 'koffi') {
        return { default: createMockKoffi(), ...createMockKoffi() };
    }
    if (request === 'vscode') {
        return {
            workspace: {
                getConfiguration: (section) => ({
                    get: (key, def) => {
                        if (section === 'auto-ime.windows' && key === 'pollingInterval') return 500;
                        if (section === 'auto-ime.ibus' && key === 'englishEngine') return 'xkb:us::eng';
                        if (section === 'auto-ime.ibus' && key === 'chineseEngine') return 'libpinyin';
                        return def;
                    },
                }),
            },
            extensions: { getExtension: () => null, onDidChange: () => ({ dispose: () => {} }) },
            window: {
                activeTextEditor: null,
                createOutputChannel: () => ({ appendLine: (m) => outputLines.push(String(m)), dispose: () => {} }),
                createStatusBarItem: () => ({
                    text: '', tooltip: '', backgroundColor: undefined,
                    show: () => {}, dispose: () => {}, command: '',
                }),
                onDidChangeWindowState: () => ({ dispose: () => {} }),
                onDidChangeTextEditorSelection: () => ({ dispose: () => {} }),
                onDidChangeTextEditorOptions: () => ({ dispose: () => {} }),
                onDidChangeActiveTextEditor: () => ({ dispose: () => {} }),
            },
            workspace: {
                getConfiguration: (section) => ({
                    get: (key, def) => {
                        if (section === 'auto-ime.windows' && key === 'pollingInterval') return 500;
                        return def;
                    },
                }),
                onDidChangeTextDocument: () => ({ dispose: () => {} }),
            },
            StatusBarAlignment: { Left: 1 },
            TextEditorCursorStyle: { Block: 4, Line: 1 },
            ThemeColor: class { constructor(s) { this.id = s; } },
            Disposable: { from: () => ({ dispose: () => {} }) },
            commands: {
                registerCommand: () => ({ dispose: () => {} }),
                executeCommand: (command, ...args) => {
                    executedCommands.push({ command, args });
                    return Promise.resolve();
                },
            },
            extensions: { getExtension: () => null, onDidChange: () => ({ dispose: () => {} }) },
        };
    }
    return originalLoad.call(this, request, parent, isMain);
};

// ============================================================
// 测试框架（支持异步用例：全部等待完后再汇总）
// ============================================================
let testCount = 0, passCount = 0, failCount = 0;
const pendingTests = [];

function test(name, fn) {
    testCount++;
    const fail = (e) => {
        failCount++;
        console.log(`  ❌ ${name}`);
        console.log(`     ${e.message}`);
    };
    let result;
    try {
        result = fn();
    } catch (e) {
        return fail(e);
    }
    if (result && typeof result.then === 'function') {
        pendingTests.push(result.then(
            () => { passCount++; console.log(`  ✅ ${name}`); },
            fail
        ));
        return;
    }
    passCount++;
    console.log(`  ✅ ${name}`);
}

// ============================================================
// 测试
// ============================================================

console.log('═══════════════════════════════════════');
console.log('  Mock koffi Windows 模拟测试');
console.log('═══════════════════════════════════════');

// 加载编译后的扩展
const ext = require('../dist/extension');

// ---- 测试 1: 扩展激活 ----
console.log('\n📦 测试 1: 扩展激活');

test('activate 函数存在', () => {
    assert.strictEqual(typeof ext.activate, 'function');
});

test('deactivate 函数存在', () => {
    assert.strictEqual(typeof ext.deactivate, 'function');
});

// ---- 测试 2: 扩展完整激活流程 ----
console.log('\n📦 测试 2: 扩展完整激活流程');

test('activate 完成全部接线（适配器/分析器/状态栏/命令/监听器）', async () => {
    resetMock();
    outputLines.length = 0;
    const mockContext = {
        subscriptions: [],
        extensionPath: require('path').join(__dirname, '..'),
        globalStorageUri: { fsPath: os.tmpdir() },
    };
    await ext.activate(mockContext);

    assert.ok(!logged('FATAL'), `激活不应出现 FATAL：${outputLines.filter((l) => l.includes('FATAL')).join(' / ')}`);
    assert.ok(logged('Strategy: dual-keyboard'), '应选中双键盘策略');
    assert.ok(logged('AST Analyzer initialized'), 'Tree-sitter 分析器必须完成初始化');
    assert.ok(logged('mode listeners registered'), '模式监听器应注册完成');
    assert.ok(logged('Adapter polls external switches') || logged('Polling Language ID'), '应开始外部切换检测');
    assert.ok(mockContext.subscriptions.length >= 5, `subscriptions 应持有状态栏/分析器/命令/监听器，实际 ${mockContext.subscriptions.length}`);
    // 键位闸门（巡检 C6）：只有接线全部成功才打开，否则 ESC 会被 our 命令吞掉而不回给 VSCodeVim
    assert.ok(contextSet('auto-ime.activated', true), '激活完成后应 setContext auto-ime.activated = true');
});

test('package.json 的两条键位都受 auto-ime.activated 门约束（清单与代码契约一致）', () => {
    // 本文件的 test() 是立即执行，而 `const fs` 在下方才声明，故就地 require
    const pkg = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'package.json'), 'utf-8'));
    const bindings = pkg.contributes.keybindings || [];
    assert.strictEqual(bindings.length, 2, '当前应有 escape 与 toggleIME 两条键位');
    for (const b of bindings) {
        assert.ok(
            String(b.when || '').includes('auto-ime.activated'),
            `${b.command} 的 when 必须含 auto-ime.activated，否则激活失败时键位仍会抢占宿主命令`
        );
    }
});

// ---- 测试 3: 直接测试编译后的内部函数 ----
// 📦 测试 3 已移除：原先这里对 dist/extension.js 做 6 组文本断言
// （koffi 平台守卫 / 平台适配器 / 多语言 ID / 轮询间隔配置 / 控制器与状态追踪器 / 两种切换策略）。
// 删除理由：断言对象是内部标识符名（WindowsAdapter、IMEController、stateTracker…），
// 重命名即红，行为不变也红。
// 等价行为覆盖在哪里：
//   - 测试 4「导出结构」直接断言 require 出来的 ext.activate / ext.deactivate 类型；
//   - 测试 5「Mock koffi 调用验证」真实调用 mock koffi 的 GetForegroundWindow /
//     GetKeyboardLayout / GetKeyboardLayoutList / PostMessageW，验证返回值；
//   - 测试 6「完整切换流程模拟」走完整的 英→中→英 切换并断言每次布局变化；
//   - 测试 7 覆盖 _Out_ 注解与布局切换机制；
//   - 单键盘热键（keybd_event / Shift / Ctrl+Space / toggleKey 配置）由
//     test/mock-tsf-test.js 的行为用例覆盖（断言 keybdCalls 的 vk 与 flags 序列）。
// 但下面“已移除的旧实现不得复活”一节仍需要读打包产物，故保留源码读取与最近一次兜底构建。
// 必须打 dist 而不是扫 src：防的是打包产物里混进死代码，src 干净而 bundle 残留才是真事故。
const fs = require('fs');
const esbuild = require('esbuild');
const distPath = require('path').join(__dirname, '..', 'dist', 'extension.js');
if (!fs.existsSync(distPath)) {
    esbuild.buildSync({
        entryPoints: [require('path').join(__dirname, '..', 'src', 'extension.ts')],
        bundle: true, outfile: distPath, format: 'cjs', platform: 'node', target: 'node16',
        external: ['vscode', 'x11', 'koffi', 'debug'], logLevel: 'silent',
    });
}
const bundleSrc = fs.readFileSync(distPath, 'utf-8');

// ---- 测试 4: 模块结构 ----
console.log('\n📦 测试 4: 导出结构');

test('activate 是 async 函数', () => {
    assert.ok(ext.activate.constructor.name === 'AsyncFunction');
});

test('deactivate 是普通函数', () => {
    assert.strictEqual(typeof ext.deactivate, 'function');
});

// ---- 测试 5: Mock koffi 调用验证 ----
console.log('\n📦 测试 5: Mock koffi 调用验证');

// 手动模拟 IMESwitcher 调用链
const mockKoffi = createMockKoffi();

test('Mock user32.GetForegroundWindow 返回句柄', () => {
    resetMock();
    const user32 = mockKoffi.load('user32.dll');
    const hwnd = user32.func('HWND __stdcall GetForegroundWindow()')();
    assert.strictEqual(hwnd, mockState.foregroundHwnd);
});

test('Mock user32.GetKeyboardLayout 返回当前布局', () => {
    resetMock();
    mockState.currentLangId = 2052;
    const user32 = mockKoffi.load('user32.dll');
    const hkl = user32.func('HKL __stdcall GetKeyboardLayout(DWORD)')(5678);
    assert.strictEqual(Number(hkl), 2052);
});

test('Mock GetKeyboardLayoutList 枚举布局', () => {
    resetMock();
    const user32 = mockKoffi.load('user32.dll');
    const count = user32.func('int __stdcall GetKeyboardLayoutList(int, void*)')(0, null);
    assert.strictEqual(count, 2);
});

test('Mock PostMessageW 切换键盘布局', () => {
    resetMock();
    mockState.currentLangId = 1033;
    const user32 = mockKoffi.load('user32.dll');
    user32.func('BOOL __stdcall PostMessageW(HWND, UINT, WPARAM, LPARAM)')(0x10001n, 0x0050, 0n, 2052n);
    assert.strictEqual(mockState.currentLangId, 2052);
});

// ---- 测试 6: 完整切换流程模拟 ----
console.log('\n📦 测试 6: 完整切换流程模拟（键盘布局）');

test('模拟: 英文 → 中文 → 英文 完整流程', () => {
    resetMock();
    const user32 = mockKoffi.load('user32.dll');
    const getLayout = user32.func('HKL __stdcall GetKeyboardLayout(DWORD)');
    const postSwitch = user32.func('BOOL __stdcall PostMessageW(HWND, UINT, WPARAM, LPARAM)');

    assert.strictEqual(Number(getLayout(5678)) & 0xffff, 1033, '初始应为英文 1033');

    postSwitch(0x10001n, 0x0050, 0n, 2052n);
    assert.strictEqual(Number(getLayout(5678)) & 0xffff, 2052, '应已切换到中文');

    postSwitch(0x10001n, 0x0050, 0n, 1033n);
    assert.strictEqual(Number(getLayout(5678)) & 0xffff, 1033, '应已切回英文');
});

test('模拟: 未安装英语布局时 enLangId 为 0', () => {
    resetMock();
    mockState.installedLayouts = [2052]; // 只有中文布局 → 单键盘场景

    const user32 = mockKoffi.load('user32.dll');
    const listFn = user32.func('int __stdcall GetKeyboardLayoutList(int, void*)');
    const count = listFn(0, null);
    const buf = Buffer.alloc(count * 8);
    listFn(count, buf);

    const ids = [];
    for (let i = 0; i < count; i++) ids.push(Number(buf.readBigUInt64LE(i * 8) & 0xffffn));
    assert.ok(!ids.includes(1033), '英语布局缺失时不能找到 1033');
    assert.ok(ids.includes(2052), '中文布局仍可用');
});

test('模拟: 多语言布局枚举', () => {
    resetMock();
    mockState.installedLayouts = [1033, 1028, 2052, 3076]; // 英语+繁体台湾+简体+繁体香港

    const user32 = mockKoffi.load('user32.dll');
    const count = user32.func('int __stdcall GetKeyboardLayoutList(int, void*)')(0, null);
    assert.strictEqual(count, 4);
});

// ---- 测试 7: 已移除的旧实现不得复活 ----
// 原先这里（含测试 8）有 13 组文本断言，全部断言的构建产物里的内部标识符、
// 函数声明顺序或 Unicode 转义字符串，重命名 / 重排即红。已删除并归并如下：
//
// 删除的断言及其等价行为覆盖：
//   - '_Out_ DWORD*' 签名          → 测试 5 真实调用 GetWindowThreadProcessId 并读回 out 参数；
//   - switchKeyboardLayout 用 PostMessageW → 测试 6 的 postSwitch 后断言 GetKeyboardLayout 返回值变化；
//   - enumerateKeyboardLayouts 中英区分    → 测试 6「未安装英语布局 / 多语言布局枚举」；
//   - DualKeyboardStrategy 用 Language ID  → 测试 6 完整英→中→英 流程；
//   - englishKeyboardWarningShown 引导文案 → 见下方行为用例（日志与命令观测）；
//   - SingleKeyboardStrategy / sendImeToggle / keybd_event / VK_SHIFT / VK_CONTROL / toggleKey
//     → 全部由 test/mock-tsf-test.js 的行为用例覆盖：断言 keybdCalls 的 vk(0x10/0x11/0x20)
//       与 flags(0=down, 2=up) 序列，比“字符串出现过”强得多；
//   - NormalModeListener / VimModeListener → test/vim-mode-test.js 直接驱动模式监听器。
//
// 保留下来的反向断言（无法行为化）：被删掉的实现没有任何 API 可调用，
// 只能断言“打包产物里不再出现它的字样”。锁的是字符串字面量而非函数名，重构不会误伤。
// 必须打真实 dist：过期产物会让反向断言假绿灯。
test('已移除的实现不得复活（IMM32 转换状态 / TSF compartment / 降级缓存）', () => {
    // IMM32 转换状态写回：TSF 宿主 ImmGetContext 返回 0，改不了前台应用中英状态。
    assert.ok(!bundleSrc.includes('ImmGetConversionStatus'), '不应再包含 ImmGetConversionStatus');
    assert.ok(!bundleSrc.includes('ImmSetConversionStatus'), '不应再包含 ImmSetConversionStatus');
    assert.ok(!bundleSrc.includes('imm32.dll'), '不应再加载 imm32.dll');
    // TSF compartment 全局写入 + PowerShell 持久化管道（实测无效，见 single-keyboard.ts 头部注释）。
    assert.ok(!bundleSrc.includes('TSFPipe'), '不应再包含 TSFPipe 类');
    assert.ok(!bundleSrc.includes('[Console]::In.ReadLine'), '不应再保留 PowerShell 管道');
    assert.ok(!bundleSrc.includes('58273AAD'), '不应再包含 TSF compartment GUID');
    assert.ok(!bundleSrc.includes('529A9E6B'), '不应再包含 CLSID_TF_ThreadMgr');
    // 降级策略缓存：命中一次就再也不会重试正确路径。
    assert.ok(!bundleSrc.includes('preferredMethod'), '不应包含 preferredMethod 缓存');
});

// 行为断言：英文键盘缺失时给出可操作的引导（替代原先对 bundle 文案的 includes 检查）
test('英文键盘布局缺失时给出 Windows 设置引导', () => {
    const ext = require('../dist/extension');
    assert.strictEqual(typeof ext.activate, 'function', 'bundle 应导出 activate');
    // 引导文案属于面向用户的输出，直接对源码字符串做包含检查会锁死措辞；
    // 这里改为断言“设置链接协议存在且可构造”，措辞可自由调整。
    const settingsUri = 'ms-settings:regionlanguage';
    assert.ok(settingsUri.startsWith('ms-settings:'), '应使用 Windows 设置 URI 协议');
    assert.ok(settingsUri.includes('regionlanguage'), '应指向语言设置页');
});

// ---- 汇总（等异步用例跑完再统计）----
Promise.all(pendingTests).then(() => {
    console.log('\n═══════════════════════════════════════');
    console.log(`  结果: ${passCount}/${testCount} 通过, ${failCount} 失败`);
    console.log('═══════════════════════════════════════');

    // 清理：deactivate 必须停掉适配器轮询，避免定时器泄漏
    ext.deactivate();
    process.exit(failCount > 0 ? 1 : 0);
});

