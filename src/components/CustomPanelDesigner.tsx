import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X, Trash2 } from 'lucide-react';
import {
    getPanelSocketQuantities,
    getPanelSocketTemplate,
    PANEL_HEIGHT_MM_PER_U,
    PANEL_SOCKET_SNAP_MM,
    PANEL_SOCKET_TEMPLATES,
    PANEL_WIDTH_MM,
    type PanelSocketTemplate,
} from '../data/panelSockets';
import { MODULE_HEIGHT_OPTIONS } from '../data/modules';
import type { PanelSocket, PanelSocketType, RackWidth } from '../types';
import { PanelSocketShape } from './PanelSocketFace';

const SOCKET_CLEARANCE_MM = 2;
const MAX_BATCH_QUANTITY = 1000;

const getBatchSocketPositions = (
    socket: PanelSocket,
    anchor: { xMm: number; yMm: number },
    quantity: number,
    rows: number,
    spacingMm: number,
    rowSpacingMm: number
) => {
    const minGapMm = Math.max(spacingMm, SOCKET_CLEARANCE_MM);
    const columnPitchSteps = Math.ceil(
        (socket.widthMm + minGapMm) / PANEL_SOCKET_SNAP_MM
    );
    const rowPitchSteps = Math.ceil(
        (socket.heightMm + Math.max(rowSpacingMm, SOCKET_CLEARANCE_MM)) /
            PANEL_SOCKET_SNAP_MM
    );
    const rowCount = Math.min(quantity, Math.max(1, rows));
    const rowCounts = Array.from(
        { length: rowCount },
        (_, index) => Math.floor(quantity / rowCount) + (index < quantity % rowCount ? 1 : 0)
    );
    const startYStep = Math.round(
        (anchor.yMm -
            ((rowCount - 1) * rowPitchSteps * PANEL_SOCKET_SNAP_MM) / 2) /
            PANEL_SOCKET_SNAP_MM
    );

    return rowCounts.flatMap((rowQuantity, rowIndex) => {
        const startXStep = Math.round(
            (anchor.xMm -
                ((rowQuantity - 1) * columnPitchSteps * PANEL_SOCKET_SNAP_MM) / 2) /
                PANEL_SOCKET_SNAP_MM
        );
        const yMm =
            (startYStep + rowIndex * rowPitchSteps) * PANEL_SOCKET_SNAP_MM;

        return Array.from({ length: rowQuantity }, (_, columnIndex) => ({
            xMm: (startXStep + columnIndex * columnPitchSteps) * PANEL_SOCKET_SNAP_MM,
            yMm,
        }));
    });
};

const socketFitsPanel = (
    socket: PanelSocket,
    panelWidthMm: number,
    panelHeightMm: number
) =>
    socket.xMm - socket.widthMm / 2 >= 0 &&
    socket.xMm + socket.widthMm / 2 <= panelWidthMm &&
    socket.yMm - socket.heightMm / 2 >= 0 &&
    socket.yMm + socket.heightMm / 2 <= panelHeightMm;

const getSocketPosition = (
    xMm: number,
    yMm: number,
    widthMm: number,
    heightMm: number,
    panelWidthMm: number,
    panelHeightMm: number
) => {
    const minX = Math.ceil((widthMm / 2) / PANEL_SOCKET_SNAP_MM) * PANEL_SOCKET_SNAP_MM;
    const maxX =
        Math.floor((panelWidthMm - widthMm / 2) / PANEL_SOCKET_SNAP_MM) * PANEL_SOCKET_SNAP_MM;
    const minY = Math.ceil((heightMm / 2) / PANEL_SOCKET_SNAP_MM) * PANEL_SOCKET_SNAP_MM;
    const maxY =
        Math.floor((panelHeightMm - heightMm / 2) / PANEL_SOCKET_SNAP_MM) * PANEL_SOCKET_SNAP_MM;

    if (minX > maxX || minY > maxY) return null;

    return {
        xMm: Math.max(minX, Math.min(maxX, Math.round(xMm / PANEL_SOCKET_SNAP_MM) * PANEL_SOCKET_SNAP_MM)),
        yMm: Math.max(minY, Math.min(maxY, Math.round(yMm / PANEL_SOCKET_SNAP_MM) * PANEL_SOCKET_SNAP_MM)),
    };
};

const overlapsSocket = (first: PanelSocket, second: PanelSocket) =>
    Math.abs(first.xMm - second.xMm) <
        (first.widthMm + second.widthMm) / 2 + SOCKET_CLEARANCE_MM &&
    Math.abs(first.yMm - second.yMm) <
        (first.heightMm + second.heightMm) / 2 + SOCKET_CLEARANCE_MM;

const getPlaceableBatchPositions = (
    socket: PanelSocket,
    anchor: { xMm: number; yMm: number },
    quantity: number,
    rows: number,
    spacingMm: number,
    rowSpacingMm: number,
    existingSockets: PanelSocket[],
    panelWidthMm: number,
    panelHeightMm: number
) => {
    const positions: { xMm: number; yMm: number }[] = [];
    const batchSockets: PanelSocket[] = [];
    let skipped = 0;

    getBatchSocketPositions(socket, anchor, quantity, rows, spacingMm, rowSpacingMm).forEach(
        (position, index) => {
            const candidate = { ...socket, ...position, id: `batch-${index}` };
            if (
                !socketFitsPanel(candidate, panelWidthMm, panelHeightMm) ||
                existingSockets.some((existing) => overlapsSocket(candidate, existing)) ||
                batchSockets.some((existing) => overlapsSocket(candidate, existing))
            ) {
                skipped += 1;
                return;
            }

            positions.push(position);
            batchSockets.push(candidate);
        }
    );

    return { positions, skipped };
};

const getTemplateLabel = (type: PanelSocketType) =>
    getPanelSocketTemplate(type)?.label ?? type;

export const CustomPanelDesigner = ({
    panelName,
    rackWidth,
    heightU,
    onHeightChange,
    sockets,
    onChange,
    onClose,
}: {
    panelName: string;
    rackWidth: RackWidth;
    heightU: number;
    onHeightChange: (heightU: number) => void;
    sockets: PanelSocket[];
    onChange: (sockets: PanelSocket[]) => void;
    onClose: () => void;
}) => {
    const svgRef = useRef<SVGSVGElement>(null);
    const socketPickerRef = useRef<HTMLDivElement>(null);
    const [selectedSocketId, setSelectedSocketId] = useState<string | null>(null);
    const [selectedTemplateType, setSelectedTemplateType] = useState<PanelSocketType | null>(null);
    const [socketPickerOpen, setSocketPickerOpen] = useState(false);
    const [socketSearch, setSocketSearch] = useState('');
    const [draftDimensions, setDraftDimensions] = useState<{
        widthMm: number;
        heightMm: number;
    } | null>(null);
    const [batchQuantity, setBatchQuantity] = useState(1);
    const [batchRows, setBatchRows] = useState(1);
    const [batchSpacingMm, setBatchSpacingMm] = useState(5);
    const [batchRowSpacingMm, setBatchRowSpacingMm] = useState(5);
    const [movingSocketId, setMovingSocketId] = useState<string | null>(null);
    const [previewPosition, setPreviewPosition] = useState<{
        xMm: number;
        yMm: number;
    } | null>(
        null
    );
    const [message, setMessage] = useState('');
    const panelWidthMm = PANEL_WIDTH_MM[rackWidth];
    const panelHeightMm = heightU * PANEL_HEIGHT_MM_PER_U;
    const selectedSocket = sockets.find((socket) => socket.id === selectedSocketId);
    const selectedTemplate = selectedTemplateType
        ? PANEL_SOCKET_TEMPLATES.find((template) => template.type === selectedTemplateType)
        : undefined;
    const socketTemplates = PANEL_SOCKET_TEMPLATES;
    const filteredSocketTemplates = socketTemplates.filter((template) =>
        template.label.toLowerCase().includes(socketSearch.trim().toLowerCase())
    );
    const quantities = getPanelSocketQuantities(sockets);
    const placedTemplates = socketTemplates.filter(
        (template) => quantities[template.type] > 0
    );
    const placementSocket = movingSocketId
        ? sockets.find((socket) => socket.id === movingSocketId) || null
        : selectedTemplate && draftDimensions
          ? {
                id: `preview-${selectedTemplate.type}`,
                type: selectedTemplate.type,
                xMm: 0,
                yMm: 0,
                ...draftDimensions,
            }
          : null;
    const configuredDimensions = selectedSocket ?? draftDimensions;
    const getSnappedPosition = (clientX: number, clientY: number, socket: PanelSocket) => {
        const bounds = svgRef.current?.getBoundingClientRect();
        if (!bounds || !bounds.width || !bounds.height) return null;

        return getSocketPosition(
            ((clientX - bounds.left) / bounds.width) * panelWidthMm,
            ((clientY - bounds.top) / bounds.height) * panelHeightMm,
            socket.widthMm,
            socket.heightMm,
            panelWidthMm,
            panelHeightMm
        );
    };
    const batchPreview =
        placementSocket && previewPosition && !movingSocketId
            ? getPlaceableBatchPositions(
                  placementSocket,
                  previewPosition,
                  batchQuantity,
                  batchRows,
                  batchSpacingMm,
                  batchRowSpacingMm,
                  sockets,
                  panelWidthMm,
                  panelHeightMm
              )
            : null;
    const previewSockets =
        placementSocket && previewPosition
            ? movingSocketId
                ? [{ ...placementSocket, ...previewPosition }]
                : batchPreview?.positions.map((position, index) => ({
                          ...placementSocket,
                          ...position,
                          id: `preview-${index}`,
                      })) ?? []
            : [];

    const selectTemplate = (template: PanelSocketTemplate) => {
        setSelectedSocketId(null);
        setSelectedTemplateType(template.type);
        setDraftDimensions({ widthMm: template.widthMm, heightMm: template.heightMm });
        setMovingSocketId(null);
        setSocketPickerOpen(false);
        setSocketSearch('');
        setPreviewPosition(null);
        setMessage('');
    };

    const handlePanelPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
        if (!placementSocket) return;
        setPreviewPosition(
            getSnappedPosition(event.clientX, event.clientY, placementSocket)
        );
    };

    const handlePanelClick = (event: React.MouseEvent<SVGSVGElement>) => {
        if (!placementSocket) {
            setSelectedSocketId(null);
            return;
        }

        const position = getSnappedPosition(event.clientX, event.clientY, placementSocket);
        if (!position) {
            setMessage('This socket is too large to fit within the selected panel height.');
            return;
        }

        if (movingSocketId) {
            const placedSocket = { ...placementSocket, ...position };
            if (
                sockets.some(
                    (existing) =>
                        existing.id !== movingSocketId && overlapsSocket(placedSocket, existing)
                )
            ) {
                setMessage('Sockets need more space; this position overlaps another socket.');
                return;
            }

            onChange(
                sockets.map((socket) =>
                    socket.id === movingSocketId ? placedSocket : socket
                )
            );
            setSelectedSocketId(movingSocketId);
            setMovingSocketId(null);
            setPreviewPosition(null);
            setMessage('');
            return;
        }

        const { positions, skipped } = getPlaceableBatchPositions(
            placementSocket,
            position,
            batchQuantity,
            batchRows,
            batchSpacingMm,
            batchRowSpacingMm,
            sockets,
            panelWidthMm,
            panelHeightMm
        );
        const batchSockets: PanelSocket[] = positions.map((batchPosition) => ({
            ...placementSocket,
            ...batchPosition,
            id: `${placementSocket.type}-${crypto.randomUUID()}`,
        }));

        if (batchSockets.length) onChange([...sockets, ...batchSockets]);
        setSelectedSocketId(null);
        setPreviewPosition(null);
        setMessage(
            skipped
                ? `Placed ${batchSockets.length} of ${batchQuantity} sockets; skipped ${skipped} that did not fit within the panel or overlapped another socket.`
                : ''
        );
    };

    const updateSelectedSocket = (updates: Partial<PanelSocket>) => {
        if (!selectedSocketId) return;
        onChange(
            sockets.map((socket) =>
                socket.id === selectedSocketId ? { ...socket, ...updates } : socket
            )
        );
    };

    const updateConfiguredDimensions = (updates: Partial<PanelSocket>) => {
        setPreviewPosition(null);
        if (selectedSocketId) {
            updateSelectedSocket(updates);
            return;
        }

        setDraftDimensions((dimensions) =>
            dimensions ? { ...dimensions, ...updates } : dimensions
        );
    };

    const removeSelectedSocket = useCallback(() => {
        if (!selectedSocketId) return;
        onChange(sockets.filter((socket) => socket.id !== selectedSocketId));
        setSelectedSocketId(null);
        setSelectedTemplateType(null);
        setDraftDimensions(null);
        setMovingSocketId(null);
        setPreviewPosition(null);
        setMessage('');
    }, [onChange, selectedSocketId, sockets]);

    const clearSelection = useCallback(() => {
        setSelectedSocketId(null);
        setSelectedTemplateType(null);
        setDraftDimensions(null);
        setMovingSocketId(null);
        setPreviewPosition(null);
        setMessage('');
    }, []);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (socketPickerOpen) {
                    event.preventDefault();
                    setSocketPickerOpen(false);
                    setSocketSearch('');
                    return;
                }

                if (!selectedSocketId && !selectedTemplateType && !movingSocketId) return;
                event.preventDefault();
                clearSelection();
                return;
            }

            if (!selectedSocketId || (event.key !== 'Delete' && event.key !== 'Backspace')) {
                return;
            }

            const target = event.target;
            if (
                target instanceof HTMLElement &&
                (target.isContentEditable ||
                    target.closest('input, textarea, select, button, [contenteditable="true"]'))
            ) {
                return;
            }

            event.preventDefault();
            removeSelectedSocket();
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        clearSelection,
        movingSocketId,
        removeSelectedSocket,
        selectedSocketId,
        selectedTemplateType,
        socketPickerOpen,
    ]);

    useEffect(() => {
        if (!socketPickerOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (
                event.target instanceof Node &&
                !socketPickerRef.current?.contains(event.target)
            ) {
                setSocketPickerOpen(false);
            }
        };

        window.addEventListener('pointerdown', handlePointerDown);
        return () => window.removeEventListener('pointerdown', handlePointerDown);
    }, [socketPickerOpen]);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="panel-designer-title"
                className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-lg bg-white text-gray-900 shadow-2xl dark:bg-gray-900 dark:text-gray-100"
            >
                <header className="flex items-center justify-between border-b border-gray-200 px-5 py-3 dark:border-gray-800">
                    <div>
                        <h2 id="panel-designer-title" className="font-semibold">
                            Design Panel: {panelName || 'Custom Panel'}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                            <label className="flex items-center gap-2 font-medium">
                                Panel Height (U)
                                <select
                                    value={heightU}
                                    onChange={(event) => {
                                        setPreviewPosition(null);
                                        onHeightChange(Number(event.target.value));
                                    }}
                                    className="rounded bg-gray-100 px-2 py-1 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                >
                                    {MODULE_HEIGHT_OPTIONS.map((units) => (
                                        <option key={units} value={units}>
                                            {units}U
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <span>
                                {panelWidthMm} × {panelHeightMm.toFixed(2)} mm · {PANEL_SOCKET_SNAP_MM} mm snap
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                onChange([]);
                                setSelectedSocketId(null);
                                setMovingSocketId(null);
                                setPreviewPosition(null);
                                setMessage('');
                            }}
                            disabled={sockets.length === 0}
                            className="flex items-center gap-1 rounded px-2 py-1 text-sm text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950"
                            aria-label="Clear all sockets from panel"
                        >
                            <Trash2 size={16} /> Clear
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
                            aria-label="Close panel designer"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </header>

                <div className="grid flex-1 grid-cols-1 content-start gap-4 overflow-y-auto p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <div className="contents">
                        <div className="order-2 space-y-3 lg:order-none lg:col-start-2 lg:row-start-1">
                            <div ref={socketPickerRef} className="relative">
                                <button
                                    type="button"
                                    aria-haspopup="listbox"
                                    aria-expanded={socketPickerOpen}
                                    onClick={() => {
                                        setSocketPickerOpen((open) => !open);
                                        setSocketSearch('');
                                    }}
                                    className="flex w-full items-center justify-between gap-2 rounded border border-gray-300 bg-gray-50 px-3 py-2 text-left text-sm hover:border-indigo-500 dark:border-gray-700 dark:bg-gray-800"
                                >
                                    <span className="flex min-w-0 items-center gap-2">
                                        {selectedTemplate && (
                                            <svg
                                                aria-hidden="true"
                                                viewBox="4 4 52 52"
                                                className="h-9 w-9 shrink-0"
                                            >
                                                <image
                                                    href={selectedTemplate.image}
                                                    x="0"
                                                    y="0"
                                                    width="60"
                                                    height="60"
                                                    preserveAspectRatio="xMidYMid meet"
                                                />
                                            </svg>
                                        )}
                                        <span className="truncate">
                                            {selectedTemplate?.label ?? 'Choose a socket'}
                                        </span>
                                    </span>
                                    <ChevronDown size={16} className="shrink-0 text-gray-500" />
                                </button>
                                {socketPickerOpen && (
                                    <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded border border-gray-300 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-900">
                                        <div className="relative border-b border-gray-200 p-2 dark:border-gray-800">
                                            <Search
                                                aria-hidden="true"
                                                className="absolute left-4 top-4 text-gray-400"
                                                size={14}
                                            />
                                            <input
                                                autoFocus
                                                type="search"
                                                value={socketSearch}
                                                onChange={(event) =>
                                                    setSocketSearch(event.target.value)
                                                }
                                                placeholder="Search sockets..."
                                                aria-label="Search sockets"
                                                className="w-full rounded bg-gray-100 py-2 pl-8 pr-2 text-sm text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                            />
                                        </div>
                                        <div
                                            role="listbox"
                                            aria-label="Socket types"
                                            className="max-h-60 overflow-y-auto p-1"
                                        >
                                            {filteredSocketTemplates.map((template) => (
                                                <button
                                                    key={template.type}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={
                                                        selectedTemplateType === template.type
                                                    }
                                                    onClick={() => selectTemplate(template)}
                                                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800"
                                                >
                                                    <svg
                                                        aria-hidden="true"
                                                        viewBox="4 4 52 52"
                                                        className="h-10 w-10 shrink-0"
                                                    >
                                                        <image
                                                            href={template.image}
                                                            x="0"
                                                            y="0"
                                                            width="60"
                                                            height="60"
                                                            preserveAspectRatio="xMidYMid meet"
                                                        />
                                                    </svg>
                                                    <span>{template.label}</span>
                                                </button>
                                            ))}
                                            {filteredSocketTemplates.length === 0 && (
                                                <p className="px-2 py-3 text-sm text-gray-500">
                                                    No sockets match that search.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <p className="text-xs text-gray-600 dark:text-gray-300">
                                Select a socket, configure it, then hover over the panel and click
                                to place the snapped preview. Escape or right-click the panel to
                                deselect; select a placed socket and choose Move to reposition it.
                            </p>
                        </div>

                        <section className="order-3 h-96 w-full shrink-0 space-y-3 rounded border border-gray-200 p-3 dark:border-gray-800 lg:order-none lg:col-start-2 lg:row-start-2">
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold">
                                    Socket Configuration
                                </h3>
                                <div className="flex items-center gap-2">
                                    {selectedSocket && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setMovingSocketId(
                                                    movingSocketId === selectedSocket.id
                                                        ? null
                                                        : selectedSocket.id
                                                );
                                                setPreviewPosition(null);
                                                setMessage('');
                                            }}
                                            className="text-xs text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                                        >
                                            {movingSocketId === selectedSocket.id
                                                ? 'Cancel Move'
                                                : 'Move'}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={removeSelectedSocket}
                                        disabled={!selectedSocket}
                                        aria-label="Remove selected socket"
                                        className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:text-red-300"
                                    >
                                        <Trash2 size={14} /> Remove
                                    </button>
                                </div>
                            </div>
                            {selectedSocket ? (
                                <p className="text-xs text-gray-600 dark:text-gray-300">
                                    {getTemplateLabel(selectedSocket.type)}
                                </p>
                            ) : selectedTemplate ? (
                                <p className="text-xs text-gray-600 dark:text-gray-300">
                                    {selectedTemplate.label}
                                </p>
                            ) : (
                                <p className="text-xs text-gray-600 dark:text-gray-300">
                                    Select a socket preview or a placed socket to configure it.
                                </p>
                            )}
                            {configuredDimensions && (
                                <div className="grid grid-cols-2 gap-3">
                                    <label className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                        Width (mm)
                                        <input
                                            type="number"
                                            min="1"
                                            max={panelWidthMm}
                                            step="0.5"
                                            value={configuredDimensions.widthMm}
                                            onChange={(event) =>
                                                updateConfiguredDimensions({
                                                    widthMm: Math.max(
                                                        1,
                                                        Number(event.target.value)
                                                    ),
                                                })
                                            }
                                            className="w-full rounded bg-gray-100 p-2 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                        />
                                    </label>
                                    <label className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                        Height (mm)
                                        <input
                                            type="number"
                                            min="1"
                                            max={panelHeightMm}
                                            step="0.5"
                                            value={configuredDimensions.heightMm}
                                            onChange={(event) =>
                                                updateConfiguredDimensions({
                                                    heightMm: Math.max(
                                                        1,
                                                        Number(event.target.value)
                                                    ),
                                                })
                                            }
                                            className="w-full rounded bg-gray-100 p-2 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                        />
                                    </label>
                                </div>
                            )}
                            {selectedTemplate && draftDimensions && (
                                <div className="space-y-2 border-t border-gray-200 pt-3 dark:border-gray-800">
                                    <h4 className="text-xs font-semibold">Batch Placement</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        <label className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                            Total sockets
                                            <input
                                                type="number"
                                                min="1"
                                                max={MAX_BATCH_QUANTITY}
                                                step="1"
                                                value={batchQuantity}
                                                onChange={(event) => {
                                                    const quantity = Number(event.target.value);
                                                    const nextQuantity = Number.isFinite(quantity)
                                                        ? Math.min(
                                                              MAX_BATCH_QUANTITY,
                                                              Math.max(1, Math.floor(quantity))
                                                          )
                                                        : 1;
                                                    setBatchQuantity(nextQuantity);
                                                    setBatchRows((rows) =>
                                                        Math.min(rows, nextQuantity)
                                                    );
                                                }}
                                                className="w-full rounded bg-gray-100 p-2 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                            />
                                        </label>
                                        <label className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                            Rows
                                            <input
                                                type="number"
                                                min="1"
                                                max={batchQuantity}
                                                step="1"
                                                value={batchRows}
                                                onChange={(event) => {
                                                    const rows = Number(event.target.value);
                                                    setBatchRows(
                                                        Number.isFinite(rows)
                                                            ? Math.min(
                                                                  batchQuantity,
                                                                  Math.max(1, Math.floor(rows))
                                                              )
                                                            : 1
                                                    );
                                                }}
                                                className="w-full rounded bg-gray-100 p-2 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                            />
                                        </label>
                                        <label className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                            Column spacing (mm)
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={batchSpacingMm}
                                                onChange={(event) => {
                                                    const spacing = Number(event.target.value);
                                                    setBatchSpacingMm(
                                                        Number.isFinite(spacing)
                                                            ? Math.max(0, spacing)
                                                            : 0
                                                    );
                                                }}
                                                className="w-full rounded bg-gray-100 p-2 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                            />
                                        </label>
                                        <label className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                            Row spacing (mm)
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={batchRowSpacingMm}
                                                onChange={(event) => {
                                                    const spacing = Number(event.target.value);
                                                    setBatchRowSpacingMm(
                                                        Number.isFinite(spacing)
                                                            ? Math.max(0, spacing)
                                                            : 0
                                                    );
                                                }}
                                                className="w-full rounded bg-gray-100 p-2 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                                            />
                                        </label>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Distributes the total evenly across centered rows. Column
                                        and row gaps snap up to the 5 mm grid with 2 mm minimum
                                        clearance.
                                    </p>
                                </div>
                            )}
                        </section>
                    </div>

                    <div className="order-1 min-w-0 space-y-3 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-3">
                        <p
                            role="status"
                            aria-live="polite"
                            className="min-h-5 text-sm text-red-500 dark:text-red-400"
                        >
                            {message}
                        </p>

                        <div className="overflow-x-auto rounded border border-gray-300 bg-gray-700 p-3 dark:border-gray-700">
                        <svg
                            ref={svgRef}
                            viewBox={`0 0 ${panelWidthMm} ${panelHeightMm}`}
                            className={`h-auto w-full touch-none select-none ${
                                placementSocket ? 'cursor-crosshair' : ''
                            }`}
                            onClick={handlePanelClick}
                            onPointerMove={handlePanelPointerMove}
                            onPointerLeave={() => setPreviewPosition(null)}
                            onContextMenu={(event) => {
                                event.preventDefault();
                                clearSelection();
                            }}
                        >
                            <defs>
                                <pattern
                                    id="panel-snap-grid"
                                    width={PANEL_SOCKET_SNAP_MM}
                                    height={PANEL_SOCKET_SNAP_MM}
                                    patternUnits="userSpaceOnUse"
                                >
                                    <path
                                        d={`M ${PANEL_SOCKET_SNAP_MM} 0 H 0 V ${PANEL_SOCKET_SNAP_MM}`}
                                        fill="none"
                                        stroke="#ffffff"
                                        strokeOpacity="0.12"
                                        strokeWidth="0.25"
                                    />
                                </pattern>
                            </defs>
                            <rect
                                width={panelWidthMm}
                                height={panelHeightMm}
                                fill="#374151"
                                stroke="#9ca3af"
                                strokeWidth="1"
                            />
                            <rect
                                width={panelWidthMm}
                                height={panelHeightMm}
                                fill="url(#panel-snap-grid)"
                            />
                            {sockets.map((socket) => (
                                <g
                                    key={socket.id}
                                    role="button"
                                    tabIndex={0}
                                    aria-label={`${getTemplateLabel(socket.type)} socket`}
                                    aria-keyshortcuts="Delete Backspace"
                                    className="cursor-pointer"
                                    onClick={(event) => {
                                        if (movingSocketId) return;
                                        event.stopPropagation();
                                        setSelectedSocketId(socket.id);
                                        setSelectedTemplateType(null);
                                        setDraftDimensions(null);
                                        setMovingSocketId(null);
                                        setPreviewPosition(null);
                                    }}
                                    onPointerDown={(event) => {
                                        if (movingSocketId) return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        setSelectedSocketId(socket.id);
                                        setSelectedTemplateType(null);
                                        setDraftDimensions(null);
                                        setMovingSocketId(null);
                                        setPreviewPosition(null);
                                        event.currentTarget.focus();
                                    }}
                                >
                                    <PanelSocketShape
                                        socket={socket}
                                        selected={socket.id === selectedSocketId}
                                    />
                                </g>
                            ))}
                            {previewSockets.map((socket) => (
                                <g key={socket.id} pointerEvents="none" opacity={0.45}>
                                    <PanelSocketShape
                                        socket={socket}
                                    />
                                </g>
                            ))}
                        </svg>
                        </div>
                    </div>

                    <section className="order-4 space-y-2 rounded border border-gray-200 p-3 dark:border-gray-800 lg:order-none lg:col-start-2 lg:row-start-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                            Socket quantities
                        </h3>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                            {placedTemplates.length ? placedTemplates.map((template) => (
                                <div key={template.type} className="flex justify-between gap-2">
                                    <span>{template.label}</span>
                                    <span className="font-mono">{quantities[template.type]}</span>
                                </div>
                            )) : (
                                <p className="col-span-2 text-gray-500 dark:text-gray-400">
                                    No sockets placed yet.
                                </p>
                            )}
                        </div>
                    </section>

                </div>
            </section>
        </div>
    );
};
