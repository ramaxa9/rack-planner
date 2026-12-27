import React, { useState, useEffect, useRef } from 'react';
import {
    Server,
    Search,
    Moon,
    Sun,
    Trash2,
    Upload,
    GripVertical,
    Move,
    Pencil,
    Power,
    Download,
    FolderOpen,
    Image,
    FileText,
    ArrowLeftRight,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import type {
    ModuleType,
    PanelSocket,
    RackModule,
    RackSettings,
    RackSlot,
    RackWidth,
} from './types';
import { ModuleFace } from './components/ModuleFace';
import { CustomPanelDesigner } from './components/CustomPanelDesigner';
import { COLOR_OPTIONS } from './constants/colors';
import { MODULE_HEIGHT_OPTIONS, PREDEFINED_MODULES } from './data/modules';
import { getPanelSocketQuantities, PANEL_SOCKET_TEMPLATES } from './data/panelSockets';

// --- Constants for Proportional Rendering ---
const U_PIXELS = 90;
const PIXELS_PER_INCH = U_PIXELS / 1.75;
const WIDTH_19_INCH = Math.round(19 * PIXELS_PER_INCH);
const WIDTH_10_INCH = Math.round(10 * PIXELS_PER_INCH);
const RAIL_WIDTH = Math.round(0.625 * PIXELS_PER_INCH);

type RackView = 'front' | 'rear';

const getSlotModuleId = (slot: RackSlot, view: RackView) =>
    view === 'rear' ? slot.rearModuleId ?? null : slot.moduleId;

const getSlotModule = (slot: RackSlot, view: RackView) =>
    view === 'rear' ? slot.rearModule : slot.module;

const clearSlotView = (slot: RackSlot, view: RackView): RackSlot =>
    view === 'rear'
        ? { ...slot, rearModuleId: null, rearModule: undefined }
        : { ...slot, moduleId: null, module: undefined };

const setSlotView = (
    slot: RackSlot,
    view: RackView,
    moduleId: string,
    module: RackModule
): RackSlot =>
    view === 'rear'
        ? { ...slot, rearModuleId: moduleId, rearModule: module }
        : { ...slot, moduleId, module };



export default function App() {
    const [rackSettings, setRackSettings] = useState<RackSettings>({
        heightU: 10,
        widthStandard: '19inch',
    });
    const [rackSlots, setRackSlots] = useState<RackSlot[]>([]);
    const [customLibrary, setCustomLibrary] = useState<RackModule[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [scale, setScale] = useState(1);
    const containerRef = useRef<HTMLDivElement>(null);
    const rackExportRef = useRef<HTMLDivElement>(null);
    const configInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDarkMode, setIsDarkMode] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('theme');
            if (saved) {
                return saved === 'dark';
            }
            return window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        return false;
    });
    const [areAnimationsEnabled, setAreAnimationsEnabled] = useState(true);
    const [isRearView, setIsRearView] = useState(false);
    const [draggedItem, setDraggedItem] = useState<{ module: RackModule; originalIndex?: number } | null>(null);
    const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
    const [isReplaceModifierActive, setIsReplaceModifierActive] = useState(false);
    const replaceModifierRef = useRef(false);
    const [isCopyModifierActive, setIsCopyModifierActive] = useState(false);
    const copyModifierRef = useRef(false);
    const pointerDragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        module: RackModule;
        originalIndex?: number;
        started: boolean;
    } | null>(null);
    const [dragPointerPosition, setDragPointerPosition] = useState<{
        x: number;
        y: number;
    } | null>(null);
    const [isPointerDragging, setIsPointerDragging] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [libraryTab, setLibraryTab] = useState<'catalog' | 'custom'>('catalog');
    const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
    const [customName, setCustomName] = useState('');
    const [customU, setCustomU] = useState(1);
    const [customType, setCustomType] = useState<ModuleType>('generic');
    const [customColor, setCustomColor] = useState(COLOR_OPTIONS[0].value);
    const [customImage, setCustomImage] = useState<string | null>(null);
    const [customShowName, setCustomShowName] = useState(true);
    const [customPanelSockets, setCustomPanelSockets] = useState<PanelSocket[]>([]);
    const [isPanelDesignerOpen, setIsPanelDesignerOpen] = useState(false);
    const customPanelSocketQuantities = getPanelSocketQuantities(customPanelSockets);

    const updateReplaceModifier = (isActive: boolean) => {
        replaceModifierRef.current = isActive;
        setIsReplaceModifierActive(isActive);
    };

    const updateCopyModifier = (isActive: boolean) => {
        copyModifierRef.current = isActive;
        setIsCopyModifierActive(isActive);
    };

    useEffect(() => {
        const handleModifierKey = (event: KeyboardEvent) => {
            if (event.key !== 'Alt' && event.key !== 'Control') return;
            if (pointerDragRef.current) event.preventDefault();

            if (event.key === 'Alt') {
                updateReplaceModifier(event.type === 'keydown');
            } else {
                updateCopyModifier(event.type === 'keydown');
            }
        };

        document.addEventListener('keydown', handleModifierKey, true);
        document.addEventListener('keyup', handleModifierKey, true);
        return () => {
            document.removeEventListener('keydown', handleModifierKey, true);
            document.removeEventListener('keyup', handleModifierKey, true);
        };
    }, []);

    useEffect(() => {
        if (isDarkMode) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    }, [isDarkMode]);

    // Handle Responsive Scaling
    useEffect(() => {
        const handleResize = () => {
            if (containerRef.current) {
                const containerH = containerRef.current.clientHeight;
                const containerW = containerRef.current.clientWidth;

                const padding = 0; // p-8 removed
                const rackH = rackSettings.heightU * U_PIXELS + 32 + 16 + 50; // Roof(32) + Floor(16) + Buffer
                const rackW =
                    (rackSettings.widthStandard === '19inch' ? WIDTH_19_INCH : WIDTH_10_INCH) + 50; // Buffer

                const scaleH = (containerH - padding) / rackH;
                const scaleW = (containerW - padding) / rackW;

                // Fit to screen, but don't zoom in past 100%
                setScale(Math.min(1, scaleH, scaleW));
            }
        };

        window.addEventListener('resize', handleResize);
        // Call immediately and also after a short delay to ensure layout is settled
        handleResize();
        setTimeout(handleResize, 100);

        return () => window.removeEventListener('resize', handleResize);
    }, [rackSettings]);

    // Load from LocalStorage on mount
    useEffect(() => {
        try {
            const savedSettings = localStorage.getItem('rackSettings');
            const savedSlots = localStorage.getItem('rackSlots');
            const savedCustomLib = localStorage.getItem('customLibrary');

            let initialHeight = 10;

            if (savedSettings) {
                const parsedSettings = JSON.parse(savedSettings);
                if (parsedSettings.heightU > 0) {
                    setRackSettings(parsedSettings);
                    initialHeight = parsedSettings.heightU;
                }
            }

            if (savedCustomLib) {
                setCustomLibrary(JSON.parse(savedCustomLib));
            }

            if (savedSlots) {
                const parsedSlots: RackSlot[] = JSON.parse(savedSlots);

                // MIGRATION: Check if we need to migrate from 1U resolution to 0.5U resolution
                // Old format: length === initialHeight
                // New format: length === initialHeight * 2
                if (parsedSlots.length === initialHeight) {
                    console.log("Migrating rack slots to 0.5U resolution...");
                    const newSlots: RackSlot[] = [];

                    parsedSlots.forEach(oldSlot => {
                        // Create 2 new slots for each old slot
                        // 1. Top Half (Original U position)
                        newSlots.push({
                            uPosition: oldSlot.uPosition,
                            moduleId: oldSlot.moduleId,
                            module: oldSlot.module,
                            rearModuleId: oldSlot.rearModuleId,
                            rearModule: oldSlot.rearModule,
                        });

                        // 2. Bottom Half (U position - 0.5)
                        newSlots.push({
                            uPosition: oldSlot.uPosition - 0.5,
                            moduleId: oldSlot.moduleId,
                            module: oldSlot.module,
                            rearModuleId: oldSlot.rearModuleId,
                            rearModule: oldSlot.rearModule,
                        });
                    });

                    setRackSlots(newSlots);
                } else if (parsedSlots.length > 0) {
                    setRackSlots(parsedSlots);
                } else {
                    initializeRack(initialHeight);
                }
            } else {
                initializeRack(initialHeight);
            }
        } catch (error) {
            console.error('Failed to load from localStorage', error);
            // If loading fails, initialize with defaults
            initializeRack(10);
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Save to LocalStorage on changes
    useEffect(() => {
        if (!isLoading) {
            localStorage.setItem('rackSettings', JSON.stringify(rackSettings));
            localStorage.setItem('rackSlots', JSON.stringify(rackSlots));
            localStorage.setItem('customLibrary', JSON.stringify(customLibrary));
        }
    }, [rackSettings, rackSlots, customLibrary, isLoading]);

    // Initializer
    const initializeRack = (size: number) => {
        // Size is in U, but we need 2x slots for 0.5U resolution
        const numSlots = size * 2;
        const slots: RackSlot[] = Array.from({ length: numSlots }, (_, i) => ({
            // If size=10 (20 slots)
            // i=0 -> 10
            // i=1 -> 9.5
            // i=2 -> 9
            uPosition: size - (i * 0.5),
            moduleId: null,
        }));
        setRackSlots(slots);
    };

    // Smart Resize Logic
    const updateRackHeight = (newHeight: number) => {
        if (isNaN(newHeight) || newHeight < 4 || newHeight > 52) return;

        const currentSlots = rackSlots.length;
        const targetSlots = newHeight * 2; // 0.5U resolution

        if (targetSlots === currentSlots) return;

        let updatedSlots: RackSlot[];

        if (targetSlots > currentSlots) {
            // Growing: Add slots to the TOP
            const slotsToAdd = targetSlots - currentSlots;

            // Generate new slots starting from newHeight down to (oldTop + 0.5)
            const newSlots: RackSlot[] = Array.from({ length: slotsToAdd }, (_, i) => ({
                uPosition: newHeight - (i * 0.5),
                moduleId: null,
            }));
            updatedSlots = [...newSlots, ...rackSlots];
        } else {
            // Shrinking: Remove from TOP
            const slotsToRemoveCount = currentSlots - targetSlots;
            const slotsToRemove = rackSlots.slice(0, slotsToRemoveCount);
            const frontModuleIdsToRemove = new Set(
                slotsToRemove
                    .map((slot) => slot.moduleId)
                    .filter((moduleId): moduleId is string => moduleId !== null)
            );
            const rearModuleIdsToRemove = new Set(
                slotsToRemove
                    .map((slot) => slot.rearModuleId)
                    .filter((moduleId): moduleId is string => moduleId != null)
            );

            // Safety check
            const hasModules = frontModuleIdsToRemove.size > 0 || rearModuleIdsToRemove.size > 0;
            if (hasModules) {
                if (!confirm(`Reducing size will remove modules in the top ${slotsToRemoveCount / 2}U. Continue?`)) {
                    return; // Abort
                }
            }
            updatedSlots = rackSlots.slice(slotsToRemoveCount).map((slot) => {
                let updatedSlot = slot;
                if (
                    slot.moduleId !== null &&
                    frontModuleIdsToRemove.has(slot.moduleId)
                ) {
                    updatedSlot = clearSlotView(updatedSlot, 'front');
                }
                if (
                    slot.rearModuleId != null &&
                    rearModuleIdsToRemove.has(slot.rearModuleId)
                ) {
                    updatedSlot = clearSlotView(updatedSlot, 'rear');
                }
                return updatedSlot;
            });
        }

        setRackSettings((prev) => ({ ...prev, heightU: newHeight }));
        setRackSlots(updatedSlots);
    };

    // --- Drag and Drop Handlers ---

    const getDropPlan = (
        targetIndex: number,
        module: RackModule,
        originalIndex: number | undefined,
        incomingModuleId: string,
        view: RackView,
        replaceOverlapping = false,
        preserveModuleId?: string
    ): RackSlot[] | null => {
        const slotsNeeded = module.uSize * 2;
        if (
            !Number.isInteger(slotsNeeded) ||
            targetIndex < 0 ||
            (module.uSize >= 1 && targetIndex % 2 !== 0) ||
            targetIndex + slotsNeeded > rackSlots.length
        ) {
            return null;
        }

        const sourceSlot = originalIndex === undefined ? undefined : rackSlots[originalIndex];
        const sourceModuleId = sourceSlot ? getSlotModuleId(sourceSlot, view) : null;
        const sourceModule = sourceSlot ? getSlotModule(sourceSlot, view) : undefined;
        const displacedModules = new Map<
            string,
            { module: RackModule; startIndex: number }
        >();

        for (let index = targetIndex; index < targetIndex + slotsNeeded; index++) {
            const moduleId = getSlotModuleId(rackSlots[index], view);
            if (moduleId !== null && moduleId === preserveModuleId) return null;
            if (moduleId === null || moduleId === sourceModuleId || displacedModules.has(moduleId)) {
                continue;
            }

            const startIndex = rackSlots.findIndex(
                (slot) => getSlotModuleId(slot, view) === moduleId
            );
            const displacedModule = startIndex < 0 ? undefined : getSlotModule(rackSlots[startIndex], view);
            if (!displacedModule) return null;
            displacedModules.set(moduleId, { module: displacedModule, startIndex });
        }

        let plannedSlots = rackSlots.map((slot) => slot);
        const moduleIdsToClear = new Set(displacedModules.keys());
        if (sourceModuleId !== null) moduleIdsToClear.add(sourceModuleId);
        plannedSlots = plannedSlots.map((slot) => {
            const moduleId = getSlotModuleId(slot, view);
            return moduleId !== null && moduleIdsToClear.has(moduleId)
                ? clearSlotView(slot, view)
                : slot;
        });
        const clearedSlots = plannedSlots;

        const placeModule = (
            slots: RackSlot[],
            startIndex: number,
            placedModuleId: string,
            placedModule: RackModule
        ) => {
            for (let offset = 0; offset < placedModule.uSize * 2; offset++) {
                slots[startIndex + offset] = setSlotView(
                    slots[startIndex + offset],
                    view,
                    placedModuleId,
                    placedModule
                );
            }
        };

        plannedSlots = clearedSlots.map((slot) => slot);
        placeModule(plannedSlots, targetIndex, incomingModuleId, module);
        if (replaceOverlapping || displacedModules.size === 0) return plannedSlots;

        const modulesToRelocate = [...displacedModules.entries()]
            .map(([id, displaced]) => ({ id, ...displaced }))
            .sort((first, second) => first.startIndex - second.startIndex);

        const sourceEndIndex =
            originalIndex === undefined
                ? undefined
                : originalIndex + (sourceModule?.uSize ?? module.uSize) * 2;

        const relocateModules = (reserveSource: boolean) => {
            let slots = plannedSlots.map((slot) => slot);

            for (const displaced of modulesToRelocate) {
                const displacedSlots = displaced.module.uSize * 2;
                const candidateStarts = Array.from(
                    { length: slots.length - displacedSlots + 1 },
                    (_, index) => index
                )
                    .filter(
                        (startIndex) =>
                            !(displaced.module.uSize >= 1 && startIndex % 2 !== 0) &&
                            !(
                                reserveSource &&
                                originalIndex !== undefined &&
                                sourceEndIndex !== undefined &&
                                startIndex < sourceEndIndex &&
                                startIndex + displacedSlots > originalIndex
                            )
                    )
                    .sort(
                        (first, second) => {
                            const targetEnd = targetIndex + slotsNeeded;
                            const firstIsAfterTarget = first >= targetEnd;
                            const secondIsAfterTarget = second >= targetEnd;
                            if (firstIsAfterTarget !== secondIsAfterTarget) {
                                return firstIsAfterTarget ? -1 : 1;
                            }

                            return firstIsAfterTarget
                                ? first - second
                                : second - first;
                        }
                    );
                const destination = candidateStarts.find((startIndex) =>
                    slots
                        .slice(startIndex, startIndex + displacedSlots)
                        .every((slot) => getSlotModuleId(slot, view) === null)
                );

                if (destination === undefined) return null;
                slots = slots.map((slot) => slot);
                placeModule(slots, destination, displaced.id, displaced.module);
            }

            return slots;
        };

        const relocationPlan =
            relocateModules(sourceEndIndex !== undefined) ?? relocateModules(false);
        if (relocationPlan) return relocationPlan;

        if (
            originalIndex === undefined ||
            sourceModuleId === null ||
            !sourceModule ||
            displacedModules.size !== 1
        ) {
            return null;
        }

        const [displacedId, displaced] = [...displacedModules.entries()][0];
        const sourceSlots = sourceModule.uSize * 2;
        const displacedSlots = displaced.module.uSize * 2;
        const sourceEnd = originalIndex + sourceSlots;
        const displacedEnd = displaced.startIndex + displacedSlots;
        if (sourceEnd !== displaced.startIndex && displacedEnd !== originalIndex) {
            return null;
        }

        const leftStart = Math.min(originalIndex, displaced.startIndex);
        const firstModule =
            originalIndex < displaced.startIndex
                ? { id: sourceModuleId, module: sourceModule }
                : { id: displacedId, module: displaced.module };
        const secondModule =
            originalIndex < displaced.startIndex
                ? { id: displacedId, module: displaced.module }
                : { id: sourceModuleId, module: sourceModule };
        const swappedSlots = clearedSlots.map((slot) => slot);
        placeModule(swappedSlots, leftStart, secondModule.id, secondModule.module);
        placeModule(
            swappedSlots,
            leftStart + secondModule.module.uSize * 2,
            firstModule.id,
            firstModule.module
        );
        return swappedSlots;
    };

    const getDropTargetIndex = (
        clientX: number,
        clientY: number,
        module: RackModule
    ): number | null => {
        const target = document.elementFromPoint(clientX, clientY);
        const slotElement = target?.closest<HTMLElement>('[data-rack-slot-index]');
        if (!slotElement) return null;

        const index = Number(slotElement.dataset.rackSlotIndex);
        const targetSlots = Number(slotElement.dataset.rackSlotCount);
        if (
            !Number.isInteger(index) ||
            !rackSlots[index] ||
            !Number.isInteger(targetSlots) ||
            targetSlots < 1
        ) {
            return null;
        }

        const bounds = slotElement.getBoundingClientRect();
        if (bounds.height <= 0) return null;

        const baseIndex = module.uSize >= 1 && index % 2 !== 0 ? index - 1 : index;
        const sourceSlots = module.uSize * 2;
        const maxOffset = Math.max(0, targetSlots - sourceSlots);
        const placementStep = module.uSize >= 1 ? 2 : 1;
        const maxPlacementOffset =
            module.uSize >= 1 ? Math.floor(maxOffset / 2) * 2 : maxOffset;
        const placementCount = Math.floor(maxPlacementOffset / placementStep) + 1;
        const position = Math.max(
            0,
            Math.min(1, (clientY - bounds.top) / bounds.height)
        );
        const placement = Math.min(
            Math.floor(position * placementCount),
            placementCount - 1
        );

        return baseIndex + placement * placementStep;
    };

    const commitDrop = (
        targetIndex: number,
        item: { module: RackModule; originalIndex?: number },
        replaceOverlapping: boolean,
        copyDraggedModule: boolean
    ) => {
        setDragOverIndex(null);
        updateReplaceModifier(false);
        updateCopyModifier(false);

        const { module, originalIndex } = item;
        const view: RackView = isRearView ? 'rear' : 'front';
        const placementOriginalIndex = copyDraggedModule ? undefined : originalIndex;
        const preserveModuleId =
            copyDraggedModule && originalIndex !== undefined
                ? getSlotModuleId(rackSlots[originalIndex], view) ?? undefined
                : undefined;
        const originalId =
            placementOriginalIndex === undefined
                ? null
                : getSlotModuleId(rackSlots[placementOriginalIndex], view);
        const instanceId = originalId ?? `${module.id}-${Date.now()}`;
        const plannedSlots = getDropPlan(
            targetIndex,
            module,
            placementOriginalIndex,
            instanceId,
            view,
            replaceOverlapping,
            preserveModuleId
        );

        if (!plannedSlots) {
            alert(
                replaceOverlapping
                    ? 'This part does not fit at that rack position.'
                    : copyDraggedModule
                      ? 'There is not enough free rack space to copy this part. Hold Alt while dropping to replace overlapping parts.'
                      : 'There is not enough free rack space to rearrange the overlapping parts. Hold Alt while dropping to replace them.'
            );
            return;
        }

        setRackSlots(plannedSlots);
    };

    const handlePointerDown = (
        e: React.PointerEvent<HTMLDivElement>,
        module: RackModule,
        originalIndex?: number
    ) => {
        if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button'))) {
            return;
        }

        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerDragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            module,
            originalIndex,
            started: false,
        };
        setDraggedItem({ module, originalIndex });
        setDragPointerPosition({ x: e.clientX, y: e.clientY });
        setIsPointerDragging(false);
        setDragOverIndex(null);
        updateReplaceModifier(e.altKey);
        updateCopyModifier(e.ctrlKey);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const activeDrag = pointerDragRef.current;
        if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;

        if (
            !activeDrag.started &&
            Math.hypot(e.clientX - activeDrag.startX, e.clientY - activeDrag.startY) < 5
        ) {
            return;
        }

        activeDrag.started = true;
        setIsPointerDragging(true);
        setDragPointerPosition({ x: e.clientX, y: e.clientY });
        updateReplaceModifier(e.altKey);
        updateCopyModifier(e.ctrlKey);
        setDragOverIndex(
            getDropTargetIndex(e.clientX, e.clientY, activeDrag.module)
        );
    };

    const finishPointerDrag = () => {
        pointerDragRef.current = null;
        setDraggedItem(null);
        setDragOverIndex(null);
        setDragPointerPosition(null);
        setIsPointerDragging(false);
        updateReplaceModifier(false);
        updateCopyModifier(false);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        const activeDrag = pointerDragRef.current;
        if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;

        const targetIndex = activeDrag.started
            ? getDropTargetIndex(e.clientX, e.clientY, activeDrag.module)
            : null;
        const replaceOverlapping =
            e.altKey || replaceModifierRef.current || isReplaceModifierActive;
        const copyDraggedModule =
            !replaceOverlapping &&
            (e.ctrlKey || copyModifierRef.current || isCopyModifierActive);
        if (activeDrag.started && targetIndex !== null) {
            commitDrop(
                targetIndex,
                {
                    module: activeDrag.module,
                    originalIndex: activeDrag.originalIndex,
                },
                replaceOverlapping,
                copyDraggedModule
            );
        }

        finishPointerDrag();
    };

    const handlePointerCancel = () => {
        finishPointerDrag();
    };

    // --- Handlers ---
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setCustomImage(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleEditModule = (e: React.MouseEvent, module: RackModule) => {
        e.stopPropagation();
        setCustomName(module.name);
        setCustomU(module.uSize);
        setCustomType(module.type);
        setCustomColor(module.color || COLOR_OPTIONS[0].value);
        setCustomImage(module.image || null);
        setCustomShowName(module.showName !== false); // Default true
        setCustomPanelSockets(module.panelSockets || []);
        setEditingModuleId(module.id);
        setLibraryTab('custom');
    };

    const cancelEdit = () => {
        setCustomName('');
        setCustomU(1);
        setCustomType('generic');
        setCustomColor(COLOR_OPTIONS[0].value);
        setCustomImage(null);
        setCustomShowName(true);
        setCustomPanelSockets([]);
        setIsPanelDesignerOpen(false);
        setEditingModuleId(null);
    };

    const openCustomPanelDesigner = () => {
        if (customType !== 'panel') {
            setCustomType('panel');
            setCustomPanelSockets([]);
        }
        setIsPanelDesignerOpen(true);
    };

    const createOrUpdateCustomModule = () => {
        if (!customName) return;

        if (editingModuleId) {
            // Update existing
            const updatedModuleData = {
                name: customName,
                uSize: customU,
                type: customType,
                color: customColor,
                image: customImage || undefined,
                showName: customShowName,
                panelSockets: customType === 'panel' ? customPanelSockets : undefined,
            };

            const updatedLibrary = customLibrary.map((mod) =>
                mod.id === editingModuleId ? { ...mod, ...updatedModuleData } : mod
            );
            setCustomLibrary(updatedLibrary);

            // Update instances in rack
            const updatedRackSlots = rackSlots.map((slot) => {
                let updatedSlot = slot;
                if (slot.module && slot.module.id === editingModuleId) {
                    updatedSlot = {
                        ...updatedSlot,
                        module: {
                            ...slot.module,
                            ...updatedModuleData,
                        },
                    };
                }
                if (slot.rearModule && slot.rearModule.id === editingModuleId) {
                    updatedSlot = {
                        ...updatedSlot,
                        rearModule: {
                            ...slot.rearModule,
                            ...updatedModuleData,
                        },
                    };
                }
                return updatedSlot;
            });
            setRackSlots(updatedRackSlots);
        } else {
            // Create new
            const newMod: RackModule = {
                id: `custom-${Date.now()}`,
                name: customName,
                uSize: customU,
                type: customType,
                color: customColor,
                image: customImage || undefined,
                showName: customShowName,
                panelSockets: customType === 'panel' ? customPanelSockets : undefined,
            };
            setCustomLibrary([...customLibrary, newMod]);
        }

        cancelEdit(); // Resets form and editing state
        setLibraryTab('catalog');
    };

    const deleteCustomModule = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (window.confirm('Are you sure you want to delete this custom module?')) {
            if (editingModuleId === id) {
                cancelEdit();
            }
            setCustomLibrary(customLibrary.filter((m) => m.id !== id));
        }
    };

    const clearCurrentView = () => {
        const view: RackView = isRearView ? 'rear' : 'front';
        if (confirm(`Clear all units from the ${view} view?`)) {
            setRackSlots((slots) => slots.map((slot) => clearSlotView(slot, view)));
        }
    };

    const clearBothViews = () => {
        if (confirm('Clear all units from both rack views?')) {
            initializeRack(rackSettings.heightU);
        }
    };

    const saveRackConfiguration = () => {
        const configuration = {
            format: 'rack-planner',
            version: 1,
            rackSettings,
            rackSlots,
            customLibrary,
        };
        const blob = new Blob([JSON.stringify(configuration, null, 2)], {
            type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const date = new Date().toISOString().slice(0, 10);
        link.href = url;
        link.download = `rack-plan-${date}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const openRackConfiguration = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            try {
                const configuration = JSON.parse(String(reader.result));
                if (
                    configuration.format !== 'rack-planner' ||
                    configuration.version !== 1 ||
                    !configuration.rackSettings ||
                    !Array.isArray(configuration.rackSlots) ||
                    !Array.isArray(configuration.customLibrary)
                ) {
                    throw new Error('Unsupported rack configuration');
                }

                const savedHeight = configuration.rackSettings.heightU;
                const savedWidth = configuration.rackSettings.widthStandard;
                if (
                    !Number.isInteger(savedHeight) ||
                    savedHeight < 4 ||
                    savedHeight > 52 ||
                    (savedWidth !== '19inch' && savedWidth !== '10inch')
                ) {
                    throw new Error('Invalid rack settings');
                }

                setRackSettings(configuration.rackSettings);
                setRackSlots(configuration.rackSlots);
                setCustomLibrary(configuration.customLibrary);
            } catch (error) {
                console.error('Failed to open rack configuration', error);
                alert('Could not open this rack configuration. Please select a valid Rack Planner JSON file.');
            } finally {
                event.target.value = '';
            }
        };
        reader.readAsText(file);
    };

    const getRackExportDataUrl = async () => {
        if (!rackExportRef.current) {
            throw new Error('Rack view is not available');
        }

        return toPng(rackExportRef.current, {
            cacheBust: true,
            pixelRatio: 2,
            backgroundColor: isDarkMode ? '#0d1117' : '#e5e7eb',
            width: rackExportRef.current.scrollWidth,
            height: rackExportRef.current.scrollHeight,
            style: {
                transform: 'none',
                transformOrigin: 'top left',
            },
        });
    };

    const exportRackPng = async () => {
        try {
            const dataUrl = await getRackExportDataUrl();
            const link = document.createElement('a');
            link.href = dataUrl;
            link.download = 'rack-view.png';
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error('Failed to export rack PNG', error);
            alert('Could not export the rack as PNG.');
        }
    };

    const exportRackPdf = async () => {
        try {
            const dataUrl = await getRackExportDataUrl();
            const { jsPDF } = await import('jspdf');
            const element = rackExportRef.current!;
            const imageWidth = element.scrollWidth;
            const imageHeight = element.scrollHeight;
            const landscape = imageWidth > imageHeight;
            const pdf = new jsPDF({
                orientation: landscape ? 'landscape' : 'portrait',
                unit: 'mm',
                format: 'a4',
            });
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 10;
            const availableWidth = pageWidth - margin * 2;
            const availableHeight = pageHeight - margin * 2;
            const scaleFactor = Math.min(
                availableWidth / imageWidth,
                availableHeight / imageHeight
            );

            const width = imageWidth * scaleFactor;
            const height = imageHeight * scaleFactor;
            pdf.addImage(
                dataUrl,
                'PNG',
                (pageWidth - width) / 2,
                (pageHeight - height) / 2,
                width,
                height
            );
            pdf.save('rack-view.pdf');
        } catch (error) {
            console.error('Failed to export rack PDF', error);
            alert('Could not export the rack as PDF.');
        }
    };

    // Group modules by type for the library view
    const getGroupedModules = () => {
        const allModules = [...PREDEFINED_MODULES, ...customLibrary].filter((m) =>
            m.name.toLowerCase().includes(searchQuery.toLowerCase())
        );

        const groups: Record<string, RackModule[]> = {};
        const typeOrder: ModuleType[] = [
            'server',
            'storage',
            'network',
            'power',
            'accessory',
            'panel',
            'generic',
        ];

        // Initialize groups in specific order
        typeOrder.forEach((type) => (groups[type] = []));

        // Distribute modules
        allModules.forEach((m) => {
            if (!groups[m.type]) groups[m.type] = [];
            groups[m.type].push(m);
        });

        return groups;
    };

    // --- Visual Components ---

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen bg-gray-900 text-white">
                Loading Rack Planner...
            </div>
        );
    }

    const activeDragView: RackView = isRearView ? 'rear' : 'front';
    const isCopyPreviewActive =
        isCopyModifierActive && !isReplaceModifierActive;
    const previewOriginalIndex = isCopyPreviewActive
        ? undefined
        : draggedItem?.originalIndex;
    const previewIncomingModuleId =
        previewOriginalIndex !== undefined
            ? getSlotModuleId(rackSlots[previewOriginalIndex], activeDragView) ??
              `__drag-preview-${dragOverIndex}`
            : `__drag-preview-${dragOverIndex}`;
    const preservedModuleId =
        isCopyPreviewActive && draggedItem?.originalIndex !== undefined
            ? getSlotModuleId(
                  rackSlots[draggedItem.originalIndex],
                  activeDragView
              ) ?? undefined
            : undefined;
    const currentDropPlan =
        draggedItem && dragOverIndex !== null
            ? getDropPlan(
                  dragOverIndex,
                  draggedItem.module,
                  previewOriginalIndex,
                  previewIncomingModuleId,
                  activeDragView,
                  isReplaceModifierActive,
                  preservedModuleId
              )
            : null;
    const currentDropIsValid =
        !draggedItem || dragOverIndex === null || currentDropPlan !== null;
    const replacementDropPlan =
        draggedItem &&
        dragOverIndex !== null &&
        !isReplaceModifierActive
            ? getDropPlan(
                  dragOverIndex,
                  draggedItem.module,
                  draggedItem.originalIndex,
                  previewIncomingModuleId,
                  activeDragView,
                  true
              )
            : null;
    const currentDropCanReplace =
        !isReplaceModifierActive && replacementDropPlan !== null;
    const changedDropSlotIndexes = new Set<number>();
    const affectedModuleIds = new Set<string>();
    if (currentDropPlan) {
        rackSlots.forEach((slot, index) => {
            const currentModuleId = getSlotModuleId(slot, activeDragView);
            const plannedModuleId = getSlotModuleId(
                currentDropPlan[index],
                activeDragView
            );
            if (currentModuleId === plannedModuleId) return;

            changedDropSlotIndexes.add(index);
            if (currentModuleId !== null) affectedModuleIds.add(currentModuleId);
            if (plannedModuleId !== null) affectedModuleIds.add(plannedModuleId);
        });
    }
    const replacedModuleIds = new Set<string>();
    if (isReplaceModifierActive && draggedItem && dragOverIndex !== null) {
        const sourceModuleId =
            previewOriginalIndex === undefined
                ? null
                : getSlotModuleId(
                      rackSlots[previewOriginalIndex],
                      activeDragView
                  );
        for (
            let index = dragOverIndex;
            index < dragOverIndex + draggedItem.module.uSize * 2 &&
            index < rackSlots.length;
            index++
        ) {
            const moduleId = getSlotModuleId(rackSlots[index], activeDragView);
            if (moduleId !== null && moduleId !== sourceModuleId) {
                replacedModuleIds.add(moduleId);
            }
        }
    }



    return (
        <div
            className="h-screen w-full overflow-hidden flex flex-col"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
        >
            <div className="flex-1 flex flex-col bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-sans transition-colors duration-300">
                {/* Header */}
                <header className="h-14 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 flex items-center justify-between px-4 z-20 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="p-1.5 bg-indigo-600 rounded-md">
                            <Server className="text-white" size={20} />
                        </div>
                        <h1 className="font-bold tracking-tight">
                            RackPlanner{' '}
                            <span className="text-xs font-normal opacity-60 ml-1">v{__APP_VERSION__}</span>
                        </h1>
                    </div>

                    <div className="flex gap-4">
                        {/* Rack Settings in Header */}
                        <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded px-2 py-1 text-xs">
                            <span className="text-gray-500 font-medium">Size:</span>
                            <input
                                type="number"
                                min={4}
                                max={52}
                                value={rackSettings.heightU}
                                onChange={(e) => updateRackHeight(parseInt(e.target.value))}
                                className="w-12 bg-transparent border-b border-gray-400 text-center focus:outline-none"
                            />
                            <span className="text-gray-500 font-medium">U</span>
                            <div className="w-px h-4 bg-gray-300 dark:bg-gray-700 mx-1"></div>
                            <select
                                value={rackSettings.widthStandard}
                                onChange={(e) =>
                                    setRackSettings({
                                        ...rackSettings,
                                        widthStandard: e.target.value as RackWidth,
                                    })
                                }
                                className="bg-transparent text-gray-700 dark:text-gray-300 focus:outline-none cursor-pointer hover:text-indigo-500"
                            >
                                <option value="19inch">19"</option>
                                <option value="10inch">10" Mini</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setIsRearView((isRearView) => !isRearView)}
                            className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-gray-200 dark:hover:bg-gray-800"
                            aria-pressed={isRearView}
                            title={isRearView ? 'Switch to front view' : 'Switch to rear view'}
                        >
                            <ArrowLeftRight size={16} />
                            {isRearView ? 'Front view' : 'Rear view'}
                        </button>
                        <button
                            onClick={saveRackConfiguration}
                            className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800"
                            title="Save rack configuration"
                        >
                            <Download size={18} />
                        </button>
                        <button
                            onClick={() => configInputRef.current?.click()}
                            className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800"
                            title="Open rack configuration"
                        >
                            <FolderOpen size={18} />
                        </button>
                        <input
                            ref={configInputRef}
                            type="file"
                            accept=".json,application/json"
                            onChange={openRackConfiguration}
                            className="hidden"
                        />
                        <button
                            onClick={exportRackPng}
                            className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800"
                            title="Export rack as PNG"
                        >
                            <Image size={18} />
                        </button>
                        <button
                            onClick={exportRackPdf}
                            className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800"
                            title="Export rack as PDF"
                        >
                            <FileText size={18} />
                        </button>
                        <button
                            onClick={() => setAreAnimationsEnabled(!areAnimationsEnabled)}
                            className={`p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors ${areAnimationsEnabled ? 'text-green-500' : 'text-gray-400'}`}
                            title={
                                areAnimationsEnabled ? 'Disable Animations' : 'Enable Animations'
                            }
                        >
                            <Power size={18} />
                        </button>
                        <button
                            onClick={() => setIsDarkMode(!isDarkMode)}
                            className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 text-yellow-500 dark:text-indigo-400"
                        >
                            {isDarkMode ? <Moon size={18} /> : <Sun size={18} />}
                        </button>
                    </div>
                </header>

                <main className="flex-1 flex">
                    {/* LEFT: Rack Editor */}

                    <section
                        ref={containerRef}
                        className="flex-1 relative overflow-hidden flex flex-col justify-center items-center bg-gray-200 dark:bg-[#0d1117] transition-colors max-h-[calc(100vh-56px)]"
                    >
                        {/* The Rack */}

                        <div
                            ref={rackExportRef}
                            className="flex flex-col relative transition-all duration-500 ease-in-out shrink-0"
                            style={{
                                width:
                                    rackSettings.widthStandard === '19inch'
                                        ? WIDTH_19_INCH
                                        : WIDTH_10_INCH,

                                transform: `scale(${scale})`,

                                transformOrigin: 'center center',
                            }}
                        >
                            {/* Rack Roof */}
                            <div className="h-8 bg-gray-700 dark:bg-gray-800 rounded-t-sm flex items-center justify-center border-b border-gray-600 shadow-xl z-10 shrink-0">
                                <div className="w-1/3 h-2 bg-black/20 rounded-full"></div>
                            </div>

                            {/* Rails Container */}
                            <div
                                className="flex flex-col relative w-full border-x border-gray-800 bg-[#1a1b26] shadow-2xl shrink-0 transition-all duration-300 ease-in-out"
                            >
                                {/* Static Background Rails - Fixed Visuals */}
                                <div className="absolute inset-0 pointer-events-none z-0">
                                    {Array.from({ length: rackSettings.heightU }).map((_, i) => {
                                        const uNum = rackSettings.heightU - i;
                                        return (
                                            <div
                                                key={`rail-${uNum}`}
                                                style={{ height: U_PIXELS, top: i * U_PIXELS }}
                                                className="absolute w-full border-b border-gray-800/50"
                                            >
                                                {/* LEFT RAIL */}
                                                <div
                                                    className="absolute top-0 bottom-0 flex flex-col items-center"
                                                    style={{
                                                        left: `-${RAIL_WIDTH}px`,
                                                        width: `${RAIL_WIDTH}px`,
                                                    }}
                                                >
                                                    {/* Label */}
                                                    <div className="absolute top-0 flex items-center justify-center w-full h-full z-10">
                                                        <span className="text-[10px] text-gray-600 dark:text-gray-500 font-mono font-bold opacity-60">
                                                            {uNum}
                                                        </span>
                                                        <div className="absolute bottom-0 w-1/2 h-px bg-gray-400/30 dark:bg-gray-700"></div>
                                                    </div>
                                                </div>

                                                {/* Left Silver Bar (Mounting Rail) */}
                                                <div className="absolute left-[1px] top-0 bottom-0 w-4 bg-gray-300 dark:bg-gray-700 border-r border-gray-400/30 dark:border-gray-800/50 shadow-inner flex flex-col justify-between py-2 items-center overflow-hidden">
                                                    <div className="w-[8px] h-[8px] bg-black/80 rounded-[1px]" />
                                                    <div className="w-[8px] h-[8px] bg-black/80 rounded-[1px]" />
                                                    <div className="w-[8px] h-[8px] bg-black/80 rounded-[1px]" />
                                                </div>

                                                {/* RIGHT RAIL */}
                                                <div
                                                    className="absolute top-0 bottom-0 flex flex-col items-center"
                                                    style={{
                                                        right: `-${RAIL_WIDTH}px`,
                                                        width: `${RAIL_WIDTH}px`,
                                                    }}
                                                >
                                                    {/* Label */}
                                                    <div className="absolute top-0 flex items-center justify-center w-full h-full z-10">
                                                        <span className="text-[10px] text-gray-600 dark:text-gray-500 font-mono font-bold opacity-60">
                                                            {uNum}
                                                        </span>
                                                        <div className="absolute bottom-0 w-1/2 h-px bg-gray-400/30 dark:bg-gray-700"></div>
                                                    </div>
                                                </div>

                                                {/* Right Silver Bar (Mounting Rail) */}
                                                <div className="absolute right-[1px] top-0 bottom-0 w-4 bg-gray-300 dark:bg-gray-700 border-l border-gray-400/30 dark:border-gray-800/50 shadow-inner flex flex-col justify-between py-2 items-center overflow-hidden">
                                                    <div className="w-[8px] h-[8px] bg-black/80 rounded-[1px]" />
                                                    <div className="w-[8px] h-[8px] bg-black/80 rounded-[1px]" />
                                                    <div className="w-[8px] h-[8px] bg-black/80 rounded-[1px]" />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {rackSlots.map((slot, index) => {
                                    const otherView: RackView = isRearView ? 'front' : 'rear';
                                    const module = getSlotModule(slot, otherView);
                                    const previousModuleId =
                                        index > 0
                                            ? getSlotModuleId(rackSlots[index - 1], otherView)
                                            : null;

                                    if (
                                        !module ||
                                        previousModuleId === getSlotModuleId(slot, otherView)
                                    ) {
                                        return null;
                                    }

                                    return (
                                        <div
                                            key={`ghost-${index}`}
                                            aria-hidden="true"
                                            className="pointer-events-none absolute inset-x-0 z-0"
                                            style={{
                                                top: index * (U_PIXELS / 2),
                                                height: module.uSize * U_PIXELS,
                                            }}
                                        >
                                            <div className="absolute inset-0 m-px opacity-30 grayscale">
                                                <ModuleFace
                                                    module={module}
                                                    rackWidth={rackSettings.widthStandard}
                                                    isPowered={false}
                                                    face="rear"
                                                />
                                            </div>
                                        </div>
                                    );
                                })}

                                {currentDropPlan &&
                                    rackSlots.map((_, index) => {
                                        const previewSlot = currentDropPlan[index];
                                        const previewModuleId = getSlotModuleId(
                                            previewSlot,
                                            activeDragView
                                        );
                                        if (previewModuleId === null) return null;

                                        const previousPreviewModuleId =
                                            index > 0
                                                ? getSlotModuleId(
                                                      currentDropPlan[index - 1],
                                                      activeDragView
                                                  )
                                                : null;
                                        if (previousPreviewModuleId === previewModuleId) {
                                            return null;
                                        }

                                        const previewModule = getSlotModule(
                                            previewSlot,
                                            activeDragView
                                        );
                                        if (!previewModule) return null;

                                        const previewModuleSlots =
                                            previewModule.uSize * 2;
                                        const hasChangedSlots = Array.from(
                                            { length: previewModuleSlots },
                                            (_, offset) => index + offset
                                        ).some((slotIndex) =>
                                            changedDropSlotIndexes.has(slotIndex)
                                        );
                                        if (!hasChangedSlots) return null;

                                        const isIncomingModule =
                                            previewModuleId === previewIncomingModuleId;
                                        const previewColor = isIncomingModule
                                            ? 'border-indigo-400 bg-indigo-500/20'
                                            : 'border-emerald-400 bg-emerald-500/20';

                                        return (
                                            <div
                                                key={`drop-preview-${index}`}
                                                aria-hidden="true"
                                                className="pointer-events-none absolute inset-x-0 z-20"
                                                style={{
                                                    top: index * (U_PIXELS / 2),
                                                    height: previewModule.uSize * U_PIXELS,
                                                }}
                                            >
                                                <div
                                                    className={`absolute inset-0 m-px overflow-hidden border-2 ${previewColor}`}
                                                >
                                                    <div className="absolute inset-0 opacity-35">
                                                        <ModuleFace
                                                            module={previewModule}
                                                            rackWidth={rackSettings.widthStandard}
                                                            isPowered={false}
                                                            face="front"
                                                        />
                                                    </div>
                                                    <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                                        {isIncomingModule
                                                            ? 'Incoming preview'
                                                            : 'Moved preview'}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}

                                {rackSlots.map((slot, index) => {
                                    const view: RackView = isRearView ? 'rear' : 'front';
                                    const moduleId = getSlotModuleId(slot, view);
                                    const module = getSlotModule(slot, view);
                                    const isOccupied = moduleId !== null;
                                    const prevSlot = index > 0 ? rackSlots[index - 1] : null;
                                    const nextSlot = index < rackSlots.length - 1 ? rackSlots[index + 1] : null;
                                    const prevModuleId = prevSlot
                                        ? getSlotModuleId(prevSlot, view)
                                        : null;
                                    const nextModuleId = nextSlot
                                        ? getSlotModuleId(nextSlot, view)
                                        : null;

                                    // Module Logic
                                    const isModuleStart = isOccupied && prevModuleId !== moduleId;

                                    // 0.5U / Split Logic
                                    const isEvenIndex = index % 2 === 0; // Top of a U

                                    // Merging Logic for Empty Slots
                                    // We merge two empty 0.5U slots into one 1U slot ONLY if they are a Top/Bottom pair (Even/Odd).
                                    // If Top(Even) is empty AND Bottom(Odd) is empty -> Merge.

                                    let shouldRender = true;
                                    let renderedHeight = U_PIXELS; // Default 1U
                                    let isMergedEmpty = false;

                                    if (isOccupied) {
                                        if (isModuleStart) {
                                            renderedHeight = (module?.uSize || 1) * U_PIXELS;
                                        } else {
                                            shouldRender = false; // Module parts are hidden/handled by start
                                        }
                                    } else {
                                        // Empty Slot Logic
                                        if (isEvenIndex) {
                                            // Top Slot
                                            const nextOccupied = nextModuleId !== null;
                                            if (!nextOccupied) {
                                                // Both Top and Bottom are empty -> Merge
                                                renderedHeight = U_PIXELS; // 1U
                                                isMergedEmpty = true;
                                            } else {
                                                // Top is empty, Bottom is occupied -> Split look
                                                renderedHeight = U_PIXELS / 2; // 0.5U
                                            }
                                        } else {
                                            // Bottom Slot (Odd)
                                            const prevOccupied = prevModuleId !== null;
                                            if (!prevOccupied) {
                                                // Top was empty, so it handled this slot in a merge -> Skip
                                                shouldRender = false;
                                            } else {
                                                // Top was occupied, so this Bottom Empty slot is independent
                                                renderedHeight = U_PIXELS / 2; // 0.5U
                                            }
                                        }
                                    }

                                    if (!shouldRender) return null;

                                    // Drag visual logic
                                    const uSize = draggedItem?.module.uSize || 1;
                                    const slotsNeeded = uSize * 2;
                                    const isValid = currentDropIsValid;

                                    // Highlight Logic correction for Merged Slots
                                    let highlightStyle: React.CSSProperties = { inset: 0 };
                                    let showHighlight = false;

                                    if (dragOverIndex !== null) {
                                        if (isMergedEmpty) {
                                            // Merged Slot Logic (Even Index, covers Index & Index+1)

                                            // 1. Precise Target Highlight (Top/Bottom of this specific merged slot)
                                            if (dragOverIndex === index) {
                                                showHighlight = true;
                                                // If 0.5U, only top half. If 1U+, full inset.
                                                highlightStyle = uSize === 0.5
                                                    ? { top: 0, height: '50%', left: 0, right: 0 }
                                                    : { inset: 0 };
                                            } else if (uSize === 0.5 && dragOverIndex === index + 1) {
                                                // 0.5U dragging to bottom half
                                                showHighlight = true;
                                                highlightStyle = { bottom: 0, height: '50%', left: 0, right: 0 };
                                            }
                                            // 2. Multi-U Overlap Logic
                                            // If a module starts ABOVE this slot, does it extend into/over this slot?
                                            // Range: [dragOverIndex, dragOverIndex + slotsNeeded)
                                            // Current Slot Range: [index, index + 2) (Includes index and index+1)
                                            // If dragOverIndex < index AND (dragOverIndex + slotsNeeded) > index
                                            else if (dragOverIndex < index && (dragOverIndex + slotsNeeded) > index) {
                                                showHighlight = true;
                                                highlightStyle = { inset: 0 };
                                            }

                                        } else {
                                            // Standard Slot Logic
                                            // If this slot is within the drag target range
                                            if (index >= dragOverIndex && index < dragOverIndex + slotsNeeded) {
                                                showHighlight = true;
                                                highlightStyle = { inset: 0 };
                                            }
                                        }
                                    }

                                    const isMainDragTarget = dragOverIndex === index || (isMergedEmpty && dragOverIndex === index + 1);

                                    return (
                                        <div
                                            key={index}
                                            data-rack-slot-index={index}
                                            data-rack-slot-count={Math.round(
                                                renderedHeight / (U_PIXELS / 2)
                                            )}
                                            className="relative z-[1] flex w-full transition-colors"
                                            // Use renderedHeight. 
                                            // NOTE: Module Start slot calculates full height.
                                            style={{ height: renderedHeight, minHeight: renderedHeight }}
                                        >
                                            {/* (Left Rail removed - rendered in background) */}

                                            {/* Slot Content */}
                                            <div className="flex-1 relative w-full h-full group">
                                                {/* Empty Slot Placeholder */}
                                                {!isOccupied && (
                                                    <div
                                                        className="relative w-full h-full flex items-center justify-center border-b border-gray-400/20 dark:border-white/5"
                                                    >




                                                        <div className="text-gray-400/20 dark:text-white/10 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity select-none pointer-events-none">
                                                            Empty {slot.uPosition} {isMergedEmpty ? 'U' : ''}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Occupied Module */}
                                                {isModuleStart && module && (
                                                    <div
                                                        onPointerDown={(e) =>
                                                            handlePointerDown(e, module, index)
                                                        }
                                                        className={`absolute inset-x-0 inset-y-0 m-px z-10 cursor-grab touch-none active:cursor-grabbing shadow-sm group-hover:shadow-lg transition-all ${
                                                            replacedModuleIds.has(moduleId)
                                                                ? 'ring-4 ring-red-500'
                                                                : affectedModuleIds.has(moduleId)
                                                                  ? 'ring-4 ring-amber-400'
                                                                  : ''
                                                        }`}
                                                    >
                                                        <div className="relative w-full h-full">
                                                            <ModuleFace
                                                                module={module}
                                                                rackWidth={
                                                                    rackSettings.widthStandard
                                                                }
                                                                isPowered={areAnimationsEnabled}
                                                                face="front"
                                                            />

                                                            {replacedModuleIds.has(moduleId) && (
                                                                <span className="absolute left-6 top-1 z-20 rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white shadow">
                                                                    Will be replaced
                                                                </span>
                                                            )}

                                                            {/* Hover Overlay Actions */}
                                                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-end px-2 opacity-0 group-hover:opacity-100">
                                                                <div className="bg-black/80 text-white text-[10px] px-2 py-1 rounded shadow-lg backdrop-blur-md flex items-center gap-2">
                                                                    <GripVertical
                                                                        size={12}
                                                                        className="text-gray-400"
                                                                    />
                                                                    <span className="font-semibold">
                                                                        {module.name}
                                                                    </span>
                                                                    <span className="text-gray-400 border-l border-gray-600 pl-2 ml-1">
                                                                        {module.uSize}U
                                                                    </span>
                                                                    <button
                                                                        onClick={() => {
                                                                            const newSlots = [
                                                                                ...rackSlots,
                                                                            ];
                                                                            const idToDelete = moduleId;
                                                                            for (
                                                                                let i = 0;
                                                                                i < newSlots.length;
                                                                                i++
                                                                            ) {
                                                                                if (getSlotModuleId(newSlots[i], view) === idToDelete) {
                                                                                    newSlots[i] = clearSlotView(newSlots[i], view);
                                                                                }
                                                                            }
                                                                            setRackSlots(newSlots);
                                                                        }}
                                                                        className="ml-2 p-1 hover:text-red-400 transition-colors"
                                                                    >
                                                                        <Trash2 size={12} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Drop Zone Indicator */}
                                                {/* Drop Zone Indicator */}
                                                {showHighlight && (
                                                    <div
                                                        className={`absolute border-2 ${isValid ? 'border-indigo-500 bg-indigo-500/10' : 'border-red-500 bg-red-500/10'} z-30 pointer-events-none flex items-center justify-center`}
                                                        style={highlightStyle}
                                                    >
                                                        {isMainDragTarget && (
                                                            <span className={`text-xs font-bold ${isValid ? 'text-indigo-500' : 'text-red-500'} bg-white dark:bg-gray-900 px-2 py-1 rounded shadow`}>
                                                                {isValid
                                                                    ? isReplaceModifierActive
                                                                        ? 'Replace Here'
                                                                        : isCopyPreviewActive
                                                                          ? `Copy Here (${uSize}U) · Alt to Replace`
                                                                          : `Mount / Rearrange (${uSize}U) · Alt to Replace`
                                                                    : currentDropCanReplace
                                                                      ? 'Hold Alt to Replace'
                                                                      : 'Cannot Mount Here'}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* (Right Rail removed - rendered in background) */}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Floor */}
                            <div className="h-4 bg-gray-800 rounded-b-lg shadow-lg z-10 shrink-0"></div>
                            <div className="absolute -bottom-6 left-4 right-4 h-4 bg-black/30 blur-xl"></div>
                        </div>
                    </section>

                    {/* RIGHT: Library Sidebar */}
                    <aside className="w-96 bg-white dark:bg-gray-900 border-l border-gray-200 flex flex-col shadow-2xl z-30 shrink-0 overflow-hidden max-h-[calc(100vh-56px)]">
                        {/* Tabs */}
                        <div className="flex border-b border-gray-200 dark:border-gray-800">
                            <button
                                onClick={() => setLibraryTab('catalog')}
                                className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wide ${libraryTab === 'catalog' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                            >
                                Parts Library
                            </button>
                            <button
                                onClick={() => {
                                    if (editingModuleId) cancelEdit();
                                    setLibraryTab('custom');
                                }}
                                className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wide ${libraryTab === 'custom' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                            >
                                {editingModuleId ? 'Edit Module' : 'Add Custom'}
                            </button>
                        </div>

                        {/* Catalog View */}
                        {libraryTab === 'catalog' && (
                            <div className="flex-1 flex flex-col overflow-hidden">
                                <div className="p-3 border-b border-gray-200 dark:border-gray-800">
                                    <div className="relative">
                                        <Search
                                            className="absolute left-3 top-2.5 text-gray-400"
                                            size={14}
                                        />
                                        <input
                                            type="text"
                                            placeholder="Search parts..."
                                            className="w-full bg-gray-100 dark:bg-gray-800 border-none rounded-md pl-9 pr-3 py-2 text-sm focus:ring-1 focus:ring-indigo-500"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                                    {Object.entries(getGroupedModules()).map(([type, modules]) => {
                                        if (modules.length === 0) return null;
                                        return (
                                            <div key={type}>
                                                <h3 className="sticky top-0 bg-white dark:bg-gray-900 z-10 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">
                                                    {type}
                                                </h3>
                                                <div className="space-y-2">
                                                    {modules.map((module) => (
                                                        <div
                                                            key={module.id}
                                                            onPointerDown={(e) =>
                                                                handlePointerDown(e, module)
                                                            }
                                                            className="group bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-2 cursor-grab touch-none hover:border-indigo-500 hover:shadow-md transition-all flex flex-col gap-2"
                                                        >
                                                            {/* Visual Preview */}
                                                            <div
                                                                className="w-full rounded overflow-hidden relative"
                                                                style={{
                                                                    height:
                                                                        module.uSize *
                                                                        U_PIXELS *
                                                                        0.5,
                                                                }}
                                                            >
                                                                <div
                                                                    style={{
                                                                        width: '200%', // 100 / 0.5
                                                                        height:
                                                                            module.uSize * U_PIXELS,
                                                                        transform: 'scale(0.5)',
                                                                        transformOrigin: 'top left',
                                                                    }}
                                                                >
                                                                    <ModuleFace
                                                                        module={module}
                                                                        rackWidth={rackSettings.widthStandard}
                                                                        isPowered={false}
                                                                    />
                                                                </div>
                                                                {/* Draggable Hint */}
                                                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all">
                                                                    <Move
                                                                        className="text-white drop-shadow-md"
                                                                        size={16}
                                                                    />
                                                                </div>
                                                            </div>

                                                            {/* Meta - Simplified */}
                                                            <div className="flex items-center justify-between px-1">
                                                                <div className="text-[10px] text-gray-700 dark:text-gray-300 font-medium leading-tight">
                                                                    {module.name}
                                                                </div>
                                                                {module.id.startsWith(
                                                                    'custom-'
                                                                ) && (
                                                                        <div className="flex items-center gap-1">
                                                                            <button
                                                                                onClick={(e) =>
                                                                                    handleEditModule(
                                                                                        e,
                                                                                        module
                                                                                    )
                                                                                }
                                                                                className="text-gray-400 hover:text-indigo-500"
                                                                            >
                                                                                <Pencil size={12} />
                                                                            </button>
                                                                            <button
                                                                                onClick={(e) =>
                                                                                    deleteCustomModule(
                                                                                        e,
                                                                                        module.id
                                                                                    )
                                                                                }
                                                                                className="text-gray-400 hover:text-red-500"
                                                                            >
                                                                                <Trash2 size={12} />
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {Object.values(getGroupedModules()).every(
                                        (g) => g.length === 0
                                    ) && (
                                            <div className="text-center p-4 text-gray-500 text-sm">
                                                No items found
                                            </div>
                                        )}
                                </div>
                            </div>
                        )}

                        {/* Custom Creator View */}
                        {libraryTab === 'custom' && (
                            <div className="flex-1 overflow-y-auto p-4 space-y-5">
                                <button
                                    type="button"
                                    onClick={openCustomPanelDesigner}
                                    className="w-full rounded border border-indigo-500 px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/30"
                                >
                                    Custom Panel Designer
                                </button>
                                <p className="text-xs text-gray-500">
                                    For a custom panel, choose Custom Panel under Type. Its width
                                    follows the rack; set its height above and configure sockets
                                    with the designer button.
                                </p>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-gray-500">
                                        Item Name
                                    </label>
                                    <input
                                        type="text"
                                        value={customName}
                                        onChange={(e) => setCustomName(e.target.value)}
                                        className="w-full bg-gray-100 dark:bg-gray-800 border-none rounded p-2 text-sm focus:ring-1 focus:ring-indigo-500"
                                        placeholder="e.g. My Custom Server"
                                    />
                                    <div className="flex items-center gap-2 mt-1">
                                        <input
                                            type="checkbox"
                                            id="showName"
                                            checked={customShowName}
                                            onChange={(e) => setCustomShowName(e.target.checked)}
                                            className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                        />
                                        <label htmlFor="showName" className="text-xs text-gray-500 cursor-pointer select-none">Show Name on Faceplate</label>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-xs font-medium text-gray-500">
                                            Height (U)
                                        </label>
                                        <select
                                            value={customU}
                                            onChange={(e) => setCustomU(Number(e.target.value))}
                                            className="w-full bg-gray-100 dark:bg-gray-800 border-none rounded p-2 text-sm"
                                        >
                                            {MODULE_HEIGHT_OPTIONS.map((u) => (
                                                <option key={u} value={u}>
                                                    {u}U
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs font-medium text-gray-500">
                                            Type
                                        </label>
                                        <select
                                            value={customType}
                                            onChange={(e) => {
                                                const type = e.target.value as ModuleType;
                                                setCustomType(type);
                                            }}
                                            className="w-full bg-gray-100 dark:bg-gray-800 border-none rounded p-2 text-sm"
                                        >
                                            <option value="generic">Generic</option>
                                            <option value="server">Server</option>
                                            <option value="network">Networking</option>
                                            <option value="storage">Storage</option>
                                            <option value="power">Power</option>
                                            <option value="accessory">Accessory</option>
                                            <option value="panel">Custom Panel</option>
                                        </select>
                                    </div>
                                </div>

                                {customType === 'panel' && (
                                    <div className="rounded border border-gray-200 p-3 dark:border-gray-800">
                                        <p className="text-xs text-gray-500">
                                            {PANEL_SOCKET_TEMPLATES.filter(
                                                (template) =>
                                                    customPanelSocketQuantities[template.type] > 0
                                            )
                                                .map(
                                                    (template) =>
                                                    `${template.label}: ${customPanelSocketQuantities[template.type]}`
                                                )
                                                .join(' · ') || 'No sockets placed'}
                                        </p>
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-gray-500">
                                        Color
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <div
                                            className={`w-8 h-8 rounded border border-gray-300 dark:border-gray-600 ${customColor}`}
                                        ></div>
                                        <select
                                            value={customColor}
                                            onChange={(e) => setCustomColor(e.target.value)}
                                            className="flex-1 bg-gray-100 dark:bg-gray-800 border-none rounded p-2 text-sm"
                                        >
                                            {COLOR_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {customType !== 'panel' && <div className="space-y-2">
                                    <label className="text-xs font-medium text-gray-500">
                                        Faceplate Image
                                    </label>
                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        className="h-24 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg flex flex-col items-center justify-center text-gray-400 hover:text-indigo-500 hover:border-indigo-500 hover:bg-gray-50 dark:hover:bg-gray-800 transition-all cursor-pointer overflow-hidden relative"
                                    >
                                        {customImage ? (
                                            <img
                                                src={customImage}
                                                alt="Preview"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <>
                                                <Upload size={20} className="mb-1" />
                                                <span className="text-[10px]">Upload Image</span>
                                            </>
                                        )}
                                    </div>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        className="hidden"
                                        accept="image/*"
                                        onChange={handleImageUpload}
                                    />
                                    <p className="text-[10px] text-gray-500">
                                        Image will be cropped to fit the U-size aspect ratio.
                                    </p>
                                </div>}

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={cancelEdit}
                                        className="flex-1 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-md text-sm font-semibold shadow-sm transition-colors"
                                    >
                                        {editingModuleId ? 'Cancel' : 'Clear Form'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={createOrUpdateCustomModule}
                                        disabled={!customName}
                                        className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md text-sm font-semibold shadow-sm transition-colors"
                                    >
                                        {editingModuleId ? 'Update Module' : 'Save to Library'}
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="p-3 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-black/20">
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    onClick={clearCurrentView}
                                    className="flex items-center justify-center gap-1 py-1.5 text-red-500 hover:bg-red-500/10 rounded text-xs font-medium transition-colors"
                                >
                                    <Trash2 size={12} /> Clear Current View
                                </button>
                                <button
                                    onClick={clearBothViews}
                                    className="flex items-center justify-center gap-1 py-1.5 text-red-500 hover:bg-red-500/10 rounded text-xs font-medium transition-colors"
                                >
                                    <Trash2 size={12} /> Clear Both Views
                                </button>
                            </div>
                        </div>
                    </aside>
                </main>
            </div>
            {isPanelDesignerOpen && (
                <CustomPanelDesigner
                    panelName={customName}
                    rackWidth={rackSettings.widthStandard}
                    heightU={customU}
                    onHeightChange={setCustomU}
                    sockets={customPanelSockets}
                    onChange={setCustomPanelSockets}
                    onClose={() => setIsPanelDesignerOpen(false)}
                />
            )}
            {isPointerDragging && draggedItem && dragPointerPosition && (
                <div
                    aria-hidden="true"
                    className={`pointer-events-none fixed z-[100] rounded border-2 px-3 py-2 text-xs font-semibold text-white shadow-xl ${
                        isReplaceModifierActive
                            ? 'border-red-400 bg-red-700/90'
                            : isCopyModifierActive
                              ? 'border-indigo-300 bg-indigo-700/90'
                              : 'border-emerald-300 bg-emerald-700/90'
                    }`}
                    style={{
                        left: dragPointerPosition.x + 14,
                        top: dragPointerPosition.y + 14,
                    }}
                >
                    {isReplaceModifierActive
                        ? `Replace with ${draggedItem.module.name}`
                        : isCopyModifierActive
                          ? `Copy ${draggedItem.module.name}`
                          : draggedItem.originalIndex === undefined
                            ? `Add ${draggedItem.module.name}`
                            : `Move ${draggedItem.module.name}`}
                    {' · '}
                    {draggedItem.module.uSize}U
                </div>
            )}
        </div>
    );
}
