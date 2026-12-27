import type { ModuleType, PanelSocket, RackModule, RackSettings, RackSlot } from '../types';

export const DEFAULT_RACK_DEPTH_MM = 600;
export const DEFAULT_PART_DEPTH_MM = 450;
export const DEFAULT_PANEL_DEPTH_MM = 70;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isPositiveInteger = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value > 0;

const isFiniteNumber = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value);

const isModuleType = (value: unknown): value is ModuleType =>
    typeof value === 'string' &&
    [
        'server',
        'network',
        'storage',
        'power',
        'accessory',
        'panel',
        'generic',
        'video',
        'audio',
        'light',
        'av',
    ].includes(value);

const parsePanelSocket = (value: unknown): PanelSocket => {
    if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        !value.id ||
        typeof value.type !== 'string' ||
        !isFiniteNumber(value.xMm) ||
        !isFiniteNumber(value.yMm) ||
        !isFiniteNumber(value.widthMm) ||
        value.widthMm <= 0 ||
        !isFiniteNumber(value.heightMm) ||
        value.heightMm <= 0
    ) {
        throw new Error('Invalid panel socket data');
    }

    return {
        id: value.id,
        type: value.type,
        xMm: value.xMm,
        yMm: value.yMm,
        widthMm: value.widthMm,
        heightMm: value.heightMm,
    };
};

export const parseRackModule = (
    value: unknown,
    allowMissingDepth = false
): RackModule => {
    if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        !value.id ||
        typeof value.name !== 'string' ||
        !value.name.trim() ||
        typeof value.uSize !== 'number' ||
        !Number.isFinite(value.uSize) ||
        value.uSize <= 0 ||
        !Number.isInteger(value.uSize * 2) ||
        !isModuleType(value.type)
    ) {
        throw new Error('Invalid part or panel data');
    }

    const depthMm =
        value.depthMm === undefined && allowMissingDepth
            ? value.type === 'panel'
                ? DEFAULT_PANEL_DEPTH_MM
                : DEFAULT_PART_DEPTH_MM
            : value.depthMm;
    if (!isPositiveInteger(depthMm)) {
        throw new Error('Part depth must be a positive whole number of millimeters');
    }

    if (
        (value.color !== undefined && typeof value.color !== 'string') ||
        (value.image !== undefined && typeof value.image !== 'string') ||
        (value.showName !== undefined && typeof value.showName !== 'boolean') ||
        (value.panelSockets !== undefined && !Array.isArray(value.panelSockets))
    ) {
        throw new Error('Invalid part or panel data');
    }

    return {
        id: value.id,
        name: value.name,
        uSize: value.uSize,
        type: value.type,
        depthMm,
        ...(value.color !== undefined ? { color: value.color } : {}),
        ...(value.image !== undefined ? { image: value.image } : {}),
        ...(value.showName !== undefined ? { showName: value.showName } : {}),
        ...(Array.isArray(value.panelSockets)
            ? { panelSockets: value.panelSockets.map(parsePanelSocket) }
            : {}),
    };
};

export const parseRackSettings = (
    value: unknown,
    allowMissingDepth = false
): RackSettings => {
    if (
        !isRecord(value) ||
        typeof value.heightU !== 'number' ||
        !Number.isInteger(value.heightU) ||
        value.heightU < 4 ||
        value.heightU > 52 ||
        (value.widthStandard !== '19inch' && value.widthStandard !== '10inch')
    ) {
        throw new Error('Invalid rack settings');
    }

    const depthMm =
        value.depthMm === undefined && allowMissingDepth
            ? DEFAULT_RACK_DEPTH_MM
            : value.depthMm;
    if (!isPositiveInteger(depthMm)) {
        throw new Error('Rack depth must be a positive whole number of millimeters');
    }

    return {
        heightU: value.heightU,
        widthStandard: value.widthStandard,
        depthMm,
    };
};

export const parseRackSlots = (
    value: unknown,
    allowMissingDepth = false
): RackSlot[] => {
    if (!Array.isArray(value)) throw new Error('Invalid rack slot data');

    return value.map((slotValue) => {
        if (
            !isRecord(slotValue) ||
            !isFiniteNumber(slotValue.uPosition) ||
            (slotValue.moduleId !== null && typeof slotValue.moduleId !== 'string') ||
            (slotValue.rearModuleId !== undefined &&
                slotValue.rearModuleId !== null &&
                typeof slotValue.rearModuleId !== 'string')
        ) {
            throw new Error('Invalid rack slot data');
        }

        return {
            uPosition: slotValue.uPosition,
            moduleId: slotValue.moduleId,
            ...(slotValue.module !== undefined
                ? { module: parseRackModule(slotValue.module, allowMissingDepth) }
                : {}),
            ...(slotValue.rearModuleId !== undefined
                ? { rearModuleId: slotValue.rearModuleId }
                : {}),
            ...(slotValue.rearModule !== undefined
                ? { rearModule: parseRackModule(slotValue.rearModule, allowMissingDepth) }
                : {}),
        };
    });
};

export const parseCustomLibrary = (
    value: unknown,
    allowMissingDepth = false
): RackModule[] => {
    if (!Array.isArray(value)) throw new Error('Invalid custom library data');

    const modules = value.map((module) => parseRackModule(module, allowMissingDepth));
    const ids = new Set<string>();
    for (const module of modules) {
        if (!module.id.startsWith('custom-') || ids.has(module.id)) {
            throw new Error('Custom library contains an invalid or duplicate part ID');
        }
        ids.add(module.id);
    }
    return modules;
};

export const parseBuiltInDepthOverrides = (
    value: unknown
): Record<string, number> => {
    if (!isRecord(value)) throw new Error('Invalid built-in depth overrides');

    const overrides: Record<string, number> = {};
    for (const [moduleId, depthMm] of Object.entries(value)) {
        if (!moduleId || !isPositiveInteger(depthMm)) {
            throw new Error('Built-in part depths must be positive whole millimeters');
        }
        overrides[moduleId] = depthMm;
    }
    return overrides;
};
