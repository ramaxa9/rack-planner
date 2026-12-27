export type ModuleType =
    | 'server'
    | 'network'
    | 'storage'
    | 'power'
    | 'accessory'
    | 'panel'
    | 'generic'
    | 'video'
    | 'audio'
    | 'light'
    | 'av';
export type RackWidth = '19inch' | '10inch';
export type PanelSocketType =
    | 'powercon'
    | 'powercon-in'
    | 'powercon-out'
    | 'truecon'
    | 'truecon-in'
    | 'truecon-out'
    | 'xlr-3pin'
    | 'xlr-3pin-in'
    | 'xlr-3pin-out'
    | 'dmx-5pin'
    | 'dmx-5pin-in'
    | 'dmx-5pin-out'
    | 'xlr-dmx'
    | 'rj45'
    | 'ethercon'
    | 'ethercon-in'
    | 'ethercon-out'
    | 'nl4'
    | 'nl4-in'
    | 'nl4-out'
    | 'bnc'
    | 'bnc-in'
    | 'bnc-out'
    | 'schuko'
    | 'custom'
    | (string & {});

export interface PanelSocket {
    id: string;
    type: PanelSocketType;
    xMm: number;
    yMm: number;
    widthMm: number;
    heightMm: number;
}

export interface RackModule {
    id: string;
    name: string;
    uSize: number;
    depthMm: number;
    type: ModuleType;
    image?: string; // Data URL for custom image
    color?: string; // Tailwind color class or hex
    showName?: boolean; // Whether to override default label visibility
    panelSockets?: PanelSocket[];
}

export interface RackSlot {
    uPosition: number;
    moduleId: string | null;
    module?: RackModule;
    rearModuleId?: string | null;
    rearModule?: RackModule;
}

export interface RackSettings {
    heightU: number;
    widthStandard: RackWidth;
    depthMm: number;
}
