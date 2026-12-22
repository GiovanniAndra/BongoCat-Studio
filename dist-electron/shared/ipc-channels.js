"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IPC_CHANNELS = void 0;
exports.IPC_CHANNELS = {
    // Characters & Projects
    CHARACTERS_LIST: 'characters:list',
    CHARACTER_GET: 'characters:get',
    CHARACTER_SAVE: 'characters:save',
    CHARACTER_CREATE_BLANK: 'characters:create-blank',
    CHARACTER_RENAME: 'characters:rename',
    CHARACTER_DUPLICATE: 'characters:duplicate',
    CHARACTER_DELETE: 'characters:delete',
    CHARACTER_SET_ACTIVE: 'characters:set-active',
    CHARACTER_ADD_PART_ASSET: 'characters:add-part-asset',
    CHARACTER_RESOLVE_ASSET_DATA_URL: 'characters:resolve-asset-data-url',
    // Importers & Auto-detect
    DIALOG_OPEN_FILE: 'dialog:open-file',
    DIALOG_OPEN_MULTIPLE_FILES: 'dialog:open-multiple-files',
    DIALOG_OPEN_DIRECTORY: 'dialog:open-directory',
    DIALOG_SAVE_FILE: 'dialog:save-file',
    IMPORT_INSPECT_PATH: 'import:inspect-path',
    IMPORT_PNG: 'import:png',
    IMPORT_GIF: 'import:gif',
    IMPORT_ANIMATED_FRAMES: 'import:animated-frames',
    IMPORT_SPRITESHEET: 'import:spritesheet',
    IMPORT_SEQUENCE: 'import:sequence',
    IMPORT_LIVE2D_VALIDATE: 'import:live2d-validate',
    IMPORT_LIVE2D: 'import:live2d',
    EXPORT_PACKAGE: 'package:export',
    EXPORT_CHARACTER_ASSETS: 'characters:export-assets',
    IMPORT_PACKAGE: 'package:import',
    // Settings, Backup & System
    SETTINGS_GET: 'settings:get',
    SETTINGS_GET_STATUS: 'settings:get-status',
    SETTINGS_UPDATE: 'settings:update',
    SETTINGS_RESET_DEFAULTS: 'settings:reset-defaults',
    SETTINGS_EXPORT_BACKUP: 'settings:export-backup',
    SETTINGS_IMPORT_BACKUP: 'settings:import-backup',
    SYSTEM_GET_APP_INFO: 'system:get-app-info',
    SYSTEM_OPEN_STORAGE_DIR: 'system:open-storage-dir',
    SYSTEM_OPEN_SDK_DIR: 'system:open-sdk-dir',
    // Mascot Window & Context Menu
    MASCOT_OPEN: 'mascot:open',
    MASCOT_CLOSE: 'mascot:close',
    MASCOT_RENDERER_READY: 'mascot:renderer-ready',
    MASCOT_TOGGLE_PASS_THROUGH: 'mascot:toggle-pass-through',
    MASCOT_SET_BOUNDS: 'mascot:set-bounds',
    MASCOT_GET_DISPLAYS: 'mascot:get-displays',
    MASCOT_SHOW_CONTEXT_MENU: 'mascot:show-context-menu',
    // Studio Navigation event (e.g. from Mascot context menu)
    EVENT_NAVIGATE_ROUTE: 'event:navigate-route',
    // Live2D SDK & Runtime Bundle
    LIVE2D_SDK_STATUS: 'live2d:sdk-status',
    LIVE2D_INSTALL_SDK: 'live2d:install-sdk',
    LIVE2D_LOAD_BUNDLE: 'live2d:load-bundle',
    LIVE2D_TRIGGER_ACTION: 'live2d:trigger-action',
    // Input telemetry & simulated test triggers
    INPUT_GET_STATUS: 'input:get-status',
    INPUT_EMIT_TEST_SIGNAL: 'input:emit-test-signal',
    // Events Main -> Renderer
    EVENT_INPUT_SIGNAL: 'event:input-signal',
    EVENT_ACTIVE_CHARACTER_CHANGED: 'event:active-character-changed',
    EVENT_MASCOT_STARTUP_ERROR: 'event:mascot-startup-error',
    EVENT_SETTINGS_CHANGED: 'event:settings-changed',
    EVENT_INPUT_STATUS_CHANGED: 'event:input-status-changed',
    EVENT_LIVE2D_ACTION: 'event:live2d-action',
};
//# sourceMappingURL=ipc-channels.js.map