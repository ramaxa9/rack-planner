import type { PanelSocket, RackWidth } from '../types';
import { getPanelSocketImage, PANEL_HEIGHT_MM_PER_U, PANEL_WIDTH_MM } from '../data/panelSockets';

export const PanelSocketShape = ({
    socket,
    selected = false,
}: {
    socket: PanelSocket;
    selected?: boolean;
}) => {
    const image = getPanelSocketImage(socket.type);
    if (!image) return null;

    const { widthMm: width, heightMm: height } = socket;

    return (
        <g transform={`translate(${socket.xMm} ${socket.yMm})`}>
            <image
                href={image}
                x={-width / 2}
                y={-height / 2}
                width={width}
                height={height}
                preserveAspectRatio="xMidYMid meet"
            />
            {selected && (
                <rect
                    x={-width / 2 - 1.5}
                    y={-height / 2 - 1.5}
                    width={width + 3}
                    height={height + 3}
                    fill="none"
                    stroke="#818cf8"
                    strokeDasharray="2 2"
                    strokeWidth="0.75"
                    pointerEvents="none"
                />
            )}
        </g>
    );
};

export const PanelSocketFace = ({
    sockets,
    rackWidth,
    uSize,
}: {
    sockets: PanelSocket[];
    rackWidth: RackWidth;
    uSize: number;
}) => {
    const widthMm = PANEL_WIDTH_MM[rackWidth];
    const heightMm = uSize * PANEL_HEIGHT_MM_PER_U;

    return (
        <svg
            aria-label="Custom panel socket layout"
            className="h-full w-full"
            viewBox={`0 0 ${widthMm} ${heightMm}`}
            preserveAspectRatio="none"
        >
            {sockets.map((socket) => (
                <PanelSocketShape key={socket.id} socket={socket} />
            ))}
        </svg>
    );
};
