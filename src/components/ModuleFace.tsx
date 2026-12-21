import { type RackModule, type RackWidth } from '../types';
import { NetworkFace } from './module-faces/NetworkFace';
import { ServerFace } from './module-faces/ServerFace';
import { StorageFace } from './module-faces/StorageFace';
import { PowerFace } from './module-faces/PowerFace';
import { AccessoryFace } from './module-faces/AccessoryFace';
import { PanelSocketFace } from './PanelSocketFace';

const RearModuleFace = ({ module }: { module: RackModule }) => {
    const components =
        module.type === 'network'
            ? [0, 1, 2, 3].map((port) => (
                  <div
                      key={port}
                      className="h-4 w-5 rounded-sm border border-black/40 bg-gray-950 shadow-inner"
                  >
                      <div className="mx-auto mt-1 h-1 w-2 rounded-sm bg-gray-500" />
                  </div>
              ))
            : module.type === 'power'
              ? [0, 1, 2].map((outlet) => (
                    <div
                        key={outlet}
                        className="flex h-5 w-5 items-center justify-center rounded-full border border-black/50 bg-gray-950"
                    >
                        <div className="h-2 w-2 rounded-full bg-gray-700" />
                    </div>
                ))
              : [0, 1].map((fan) => (
                    <div
                        key={fan}
                        className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-gray-500/60 bg-gray-950/70"
                    >
                        <div className="h-4 w-4 rounded-full border border-gray-600" />
                    </div>
                ));

    return (
        <div
            aria-label={`${module.name} rear panel`}
            className="relative flex h-full w-full items-center justify-between border-y border-white/10 bg-gray-900/80 px-8"
        >
            <div className="absolute inset-x-8 top-1/2 h-px bg-white/10" />
            <span className="relative z-10 max-w-[40%] truncate rounded bg-black/50 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-white/70">
                {module.name}
            </span>
            <div className="relative z-10 flex items-center gap-1.5">{components}</div>
        </div>
    );
};

export const ModuleFace = ({
    module,
    rackWidth,
    className = '',
    isPowered = true,
    face = 'front',
}: {
    module: RackModule;
    rackWidth?: RackWidth;
    className?: string;
    isPowered?: boolean;
    face?: 'front' | 'rear';
}) => {
    const hasImage = !!module.image;

    // Simple visual helpers based on type/name
    const holeCount = (module.uSize || 1) * 3;

    return (
        <div
            className={`w-full h-full relative overflow-hidden flex items-center justify-center border-y border-white/10 shadow-inner ${module.color || 'bg-gray-700'} ${className}`}
            style={
                hasImage && face === 'front'
                    ? {
                        backgroundImage: `url(${module.image})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                    }
                    : {}
            }
        >
            {face === 'rear' ? (
                <RearModuleFace module={module} />
            ) : module.type === 'panel' ? (
                <PanelSocketFace
                    sockets={module.panelSockets || []}
                    rackWidth={rackWidth || '19inch'}
                    uSize={module.uSize}
                />
            ) : !hasImage && (
                <div className="flex flex-col items-center opacity-80 pointer-events-none w-full px-4">
                    {/* Label - Hide if showName is explicitly false */}
                    {module.showName !== false && (
                        <span className="font-mono text-xs uppercase tracking-widest text-white/50 mb-1">
                            {module.name.substring(0, 32)}
                        </span>
                    )}

                    {/* Visual Features based on Type */}
                    <div className="flex gap-2 w-full justify-center">
                        {/* Networking: Ports */}
                        {module.type === 'network' && (
                            <NetworkFace module={module} isPowered={isPowered} rackWidth={rackWidth} />
                        )}

                        {/* Server: Indicators or Drive Bays */}
                        {module.type === 'server' && (
                            <div className="w-full h-full">
                                <ServerFace module={module} isPowered={isPowered} rackWidth={rackWidth} />
                            </div>
                        )}

                        {/* Storage: Drive Arrays */}
                        {module.type === 'storage' && (
                            <StorageFace
                                module={module}
                                rackWidth={rackWidth}
                                isPowered={isPowered}
                            />
                        )}

                        {/* Power: Switch/Outlets */}
                        {module.type === 'power' && (
                            <PowerFace
                                module={module}
                                rackWidth={rackWidth}
                                isPowered={isPowered}
                            />
                        )}

                        {/* Accessories */}
                        {module.type === 'accessory' && (
                            <AccessoryFace
                                module={module}
                                rackWidth={rackWidth}
                                isPowered={isPowered}
                            />
                        )}
                    </div>
                </div>
            )}

            {/* Bolt Holes Visuals - Adjusted for scale */}
            <div className="absolute left-1 top-1/2 -translate-y-1/2 flex flex-col gap-5">
                {Array.from({ length: holeCount }).map((_, i) => (
                    <div key={i} className="w-2 h-2 rounded-full bg-black/50 shadow-inner"></div>
                ))}
            </div>
            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex flex-col gap-5">
                {Array.from({ length: holeCount }).map((_, i) => (
                    <div key={i} className="w-2 h-2 rounded-full bg-black/50 shadow-inner"></div>
                ))}
            </div>
        </div>
    );
};
