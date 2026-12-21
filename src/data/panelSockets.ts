import type { PanelSocket, PanelSocketType, RackWidth } from '../types';

export const PANEL_WIDTH_MM: Record<RackWidth, number> = {
    '19inch': 482.6,
    '10inch': 254,
};

export const PANEL_HEIGHT_MM_PER_U = 44.45;
export const PANEL_SOCKET_SNAP_MM = 5;

export interface PanelSocketTemplate {
    type: PanelSocketType;
    label: string;
    widthMm: number;
    heightMm: number;
    image: string;
}

const socketAssetModules = import.meta.glob<string>('../assets/sockets/*.svg', {
    eager: true,
    import: 'default',
});

const parseSocketAsset = ([assetPath, image]: [string, string]): PanelSocketTemplate => {
    const fileName = assetPath.split('/').pop()?.replace(/\.svg$/i, '') ?? assetPath;
    const match = fileName.match(
        /^(.+)_([0-9]+(?:\.[0-9]+)?)x([0-9]+(?:\.[0-9]+)?)(?:_(IN|OUT))?$/i
    );
    if (!match) {
        throw new Error(
            `Invalid socket asset filename "${fileName}". Expected NAME_WIDTHxHEIGHT[_IN|_OUT].svg.`
        );
    }

    const [, name, widthText, heightText, directionText] = match;
    const widthMm = Number(widthText);
    const heightMm = Number(heightText);
    if (!Number.isFinite(widthMm) || widthMm <= 0 || !Number.isFinite(heightMm) || heightMm <= 0) {
        throw new Error(`Socket asset "${fileName}" must specify positive width and height values.`);
    }

    const direction = directionText?.toUpperCase();
    const typeName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!typeName) {
        throw new Error(`Socket asset "${fileName}" must include a name.`);
    }

    const sizeName = `${widthMm}x${heightMm}`.replace(/\./g, 'p');
    const type = `${typeName}-${sizeName}${direction ? `-${direction.toLowerCase()}` : ''}`;
    const label = [name.replace(/[_-]+/g, ' ').trim(), direction].filter(Boolean).join(' ');

    return {
        type,
        label,
        widthMm,
        heightMm,
        image,
    };
};

const parsedSocketTemplates = Object.entries(socketAssetModules).map(parseSocketAsset);
const socketTemplateTypes = new Set<string>();
parsedSocketTemplates.forEach(({ type }) => {
    if (socketTemplateTypes.has(type)) {
        throw new Error(`Multiple socket assets resolve to the same template "${type}".`);
    }
    socketTemplateTypes.add(type);
});

export const PANEL_SOCKET_TEMPLATES = parsedSocketTemplates.sort((first, second) =>
    first.label.localeCompare(second.label)
);

const LEGACY_SOCKET_IMAGE_TYPE: Record<string, PanelSocketType> = {
    powercon: 'powercon-blue-30x30-in',
    'powercon-in': 'powercon-blue-30x30-in',
    'powercon-out': 'powercon-grey-30x30-out',
    truecon: 'truecon-30x30-in',
    'truecon-in': 'truecon-30x30-in',
    'truecon-out': 'truecon-30x30-out',
    'xlr-3pin': 'xlr-3pin-24x24-in',
    'xlr-3pin-in': 'xlr-3pin-24x24-in',
    'xlr-3pin-out': 'xlr-3pin-24x24-out',
    'dmx-5pin': 'dmx-5pin-24x24-in',
    'dmx-5pin-in': 'dmx-5pin-24x24-in',
    'dmx-5pin-out': 'dmx-5pin-24x24-out',
    'xlr-dmx': 'dmx-5pin-24x24-in',
    'ethercon-in': 'ethercon-24x24',
    'ethercon-out': 'ethercon-24x24',
    rj45: 'ethercon-24x24',
    nl4: 'nl4-24x24',
    'nl4-in': 'nl4-24x24',
    'nl4-out': 'nl4-24x24',
    bnc: 'bnc-24x24',
    'bnc-in': 'bnc-24x24',
    'bnc-out': 'bnc-24x24',
    schuko: 'schuko-50x50',
};

export const getPanelSocketTemplate = (type: PanelSocketType) => {
    const templateType = LEGACY_SOCKET_IMAGE_TYPE[type] ?? type;
    return PANEL_SOCKET_TEMPLATES.find((template) => template.type === templateType);
};

export const getPanelSocketImage = (type: PanelSocketType) =>
    getPanelSocketTemplate(type)?.image;

export const getPanelSocketQuantities = (
    sockets: PanelSocket[]
): Record<string, number> => {
    const quantities: Record<string, number> = Object.fromEntries(
        PANEL_SOCKET_TEMPLATES.map(({ type }) => [type, 0])
    );

    sockets.forEach(({ type }) => {
        const quantityType = LEGACY_SOCKET_IMAGE_TYPE[type] ?? type;
        quantities[quantityType] = (quantities[quantityType] ?? 0) + 1;
    });

    return quantities;
};
