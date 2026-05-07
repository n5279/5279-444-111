import React, { useState, useRef, useEffect } from 'react';
import { ProcessingChannel } from '../types';
import { Download, ImageIcon, ZoomIn, ZoomOut, RotateCcw, X, Maximize2, Sparkles, CheckSquare, Square, Trash2 } from './Icons';

interface GeneratedViewProps {
  channels: ProcessingChannel[];
  isGenerating: boolean;
}

export const GeneratedView: React.FC<GeneratedViewProps> = ({ channels, isGenerating }) => {
  const activeChannels = channels.filter(c => c.isEnabled && (c.result || c.status !== 'idle'));
  const [focusedChannelId, setFocusedChannelId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Auto-focus logic: if only one channel finishes successfully, focus it
  useEffect(() => {
    const successfulChannels = channels.filter(c => c.status === 'success');
    if (successfulChannels.length === 1 && !isGenerating) {
        setFocusedChannelId(successfulChannels[0].id);
    }
  }, [isGenerating, channels]);

  const focusedChannel = focusedChannelId !== null ? channels.find(c => c.id === focusedChannelId) : null;

  let viewMode: 'empty' | 'single' | 'grid' = 'empty';
  if (activeChannels.length === 0) viewMode = 'empty';
  else if (focusedChannel) viewMode = 'single';
  else viewMode = 'grid';

  const handleDownload = (url: string, name: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleSelection = (id: number) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const allSuccessfulIds = activeChannels
      .filter(c => c.status === 'success')
      .map(c => c.id);
    
    if (selectedIds.length === allSuccessfulIds.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allSuccessfulIds);
    }
  };

  const handleBulkDownload = () => {
    selectedIds.forEach(id => {
      const channel = channels.find(c => c.id === id);
      if (channel?.result) {
        handleDownload(channel.result.imageUrl, channel.name);
      }
    });
  };

  if (viewMode === 'empty') {
    return (
      <div className="h-full flex flex-col bg-white rounded-[3rem] border border-brand-gold/10 shadow-2xl items-center justify-center p-12 text-center select-none relative overflow-hidden">
         <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-brand-gold/5 via-transparent to-transparent pointer-events-none opacity-50"></div>
         
         <div className="w-32 h-32 rounded-full bg-brand-beige mx-auto mb-10 flex items-center justify-center border-2 border-brand-gold/10 shadow-inner group transition-transform duration-700 hover:rotate-12">
            <Sparkles className="w-14 h-14 text-brand-gold/40 transition-colors duration-500 group-hover:text-brand-gold" />
         </div>
         <div className="space-y-4 max-w-md relative z-10">
           <h2 className="font-serif text-3xl font-bold text-brand-charcoal">设计成果将在此时呈现</h2>
           <p className="text-stone-400 font-light leading-relaxed">
             请在左侧配置您的空间场景与产品渠道，启动 AI 引擎以生成高品质室内视觉方案。
           </p>
           <div className="pt-8">
              <p className="font-serif italic text-brand-gold text-lg">"Where Craftsmanship Meets Artificial Intelligence"</p>
           </div>
         </div>
      </div>
    );
  }

  if (viewMode === 'single' && focusedChannel) {
    return (
        <SingleImageView 
            channel={focusedChannel} 
            onBack={() => setFocusedChannelId(null)}
            onDownload={() => focusedChannel.result && handleDownload(focusedChannel.result.imageUrl, focusedChannel.name)}
        />
    );
  }

  return (
    <div className="h-full flex flex-col bg-white rounded-[3rem] border border-brand-gold/10 shadow-2xl overflow-hidden relative">
        <div className="px-10 py-8 border-b border-brand-beige flex justify-between items-center bg-white z-10">
            <div className="flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-brand-gold" />
                <h2 className="font-serif font-bold text-brand-charcoal text-2xl">
                    可视化方案展示 <span className="text-brand-gold/40 text-sm font-sans font-normal ml-2">Rendering Gallery</span>
                </h2>
            </div>
            <div className="flex items-center gap-4">
                <div className="text-[10px] font-bold text-stone-400 uppercase tracking-[0.2em]">{activeChannels.length} Active Channels</div>
            </div>
        </div>

        <div className="flex-1 overflow-y-auto p-10 bg-brand-beige/30 custom-scrollbar pb-32">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                {activeChannels.map(channel => {
                    const isSelected = selectedIds.includes(channel.id);
                    const canSelect = channel.status === 'success';

                    return (
                        <div 
                            key={channel.id} 
                            className={`flex flex-col bg-white rounded-[2.5rem] border p-2 transition-all duration-500 group relative ${
                                isSelected ? 'border-brand-gold shadow-xl shadow-brand-gold/10 scale-[1.03]' : 'border-white premium-shadow hover:scale-[1.02]'
                            }`}
                        >
                            {/* Selection Checkbox */}
                            {canSelect && (
                                <button 
                                    onClick={() => toggleSelection(channel.id)}
                                    className={`absolute top-6 left-6 z-20 p-2 rounded-xl transition-all duration-300 ${
                                        isSelected ? 'bg-brand-gold text-white scale-110 shadow-lg' : 'bg-white/80 text-stone-300 hover:text-brand-gold hover:bg-white backdrop-blur-sm'
                                    }`}
                                >
                                    {isSelected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                                </button>
                            )}

                            <div className="px-6 py-4 flex justify-between items-center">
                                <span className={`text-xs font-serif font-bold transition-colors ${isSelected ? 'text-brand-gold' : 'text-brand-charcoal'}`}>
                                    {channel.name}
                                </span>
                                <span className={`text-[9px] px-3 py-1 rounded-full font-bold tracking-widest uppercase shadow-sm ${
                                    channel.status === 'success' ? 'bg-brand-gold text-brand-charcoal' :
                                    channel.status === 'generating' ? 'bg-brand-charcoal text-white' :
                                    'bg-stone-100 text-stone-400'
                                }`}>
                                    {channel.status}
                                </span>
                            </div>
                            
                            <div className="aspect-[4/5] relative bg-brand-beige rounded-[2rem] overflow-hidden flex items-center justify-center">
                                {channel.result ? (
                                    <>
                                        <img 
                                            src={channel.result.imageUrl} 
                                            alt={channel.name} 
                                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 cursor-pointer"
                                            onClick={() => setFocusedChannelId(channel.id)}
                                        />
                                        <div className="absolute inset-0 bg-brand-charcoal/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                                            <div className="px-6 py-3 bg-white/10 backdrop-blur-md rounded-full border border-white/20 text-white text-xs font-bold flex items-center gap-2">
                                                <Maximize2 className="w-4 h-4" /> Expand Details
                                            </div>
                                        </div>
                                    </>
                                ) : channel.status === 'generating' ? (
                                    <div className="flex flex-col items-center gap-5">
                                        <div className="relative">
                                            <div className="w-16 h-16 border-4 border-brand-gold border-t-transparent rounded-full animate-spin"></div>
                                            <div className="absolute inset-0 flex items-center justify-center">
                                                <Sparkles className="w-6 h-6 text-brand-gold animate-pulse" />
                                            </div>
                                        </div>
                                        <div className="text-center space-y-1">
                                            <span className="text-sm font-serif italic text-brand-charcoal">Designing Experience...</span>
                                            <p className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Applying AI Fusion</p>
                                        </div>
                                    </div>
                                ) : channel.status === 'waiting' ? (
                                    <div className="flex flex-col items-center gap-2">
                                        <div className="w-12 h-1 bg-stone-100 rounded-full overflow-hidden relative">
                                            <div className="absolute top-0 left-0 h-full w-1/3 bg-brand-gold rounded-full animate-[progress_2s_ease-in-out_infinite]"></div>
                                        </div>
                                        <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">In Design Queue</span>
                                    </div>
                                ) : (
                                    <div className="px-10 text-center">
                                        <X className="w-10 h-10 text-red-300 mx-auto mb-3" />
                                        <span className="text-xs text-red-500 font-bold uppercase tracking-widest">{channel.error || 'Rendering Failed'}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>

        {/* Bulk Action Bar - Floating at bottom */}
        {selectedIds.length > 0 && (
            <div className="absolute bottom-10 left-1/2 -translate-x-1/2 z-[30] animate-slide-up">
                <div className="bg-brand-charcoal/90 backdrop-blur-xl rounded-full px-8 py-4 shadow-2xl border border-white/10 flex items-center gap-8 min-w-[400px]">
                    <div className="flex flex-col">
                        <span className="text-white text-xs font-bold">已选择 {selectedIds.length} 项成果</span>
                        <button onClick={handleSelectAll} className="text-[10px] text-brand-gold font-bold uppercase tracking-widest text-left hover:underline">
                            {selectedIds.length === activeChannels.filter(c => c.status === 'success').length ? '取消全选' : '选择全部成功方案'}
                        </button>
                    </div>
                    
                    <div className="h-8 w-px bg-white/10"></div>
                    
                    <div className="flex items-center gap-3">
                        <button 
                            onClick={() => setSelectedIds([])}
                            className="p-3 text-white/50 hover:text-white hover:bg-white/5 rounded-full transition-all"
                            title="清除选择"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <button 
                            onClick={handleBulkDownload}
                            className="flex items-center gap-3 px-6 py-3 bg-brand-gold hover:bg-white hover:text-brand-charcoal text-brand-charcoal rounded-full text-xs font-bold transition-all shadow-lg shadow-brand-gold/20"
                        >
                            <Download className="w-4 h-4" />
                            下载所选方案
                        </button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

const SingleImageView: React.FC<{ 
    channel: ProcessingChannel; 
    onBack: () => void;
    onDownload: () => void;
}> = ({ channel, onBack, onDownload }) => {
    const [scale, setScale] = useState(1);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

    const handleZoomIn = () => setScale((prev) => Math.min(prev + 0.5, 5));
    const handleZoomOut = () => setScale((prev) => Math.max(prev - 0.5, 0.5));
    const handleResetZoom = () => {
        setScale(1);
        setPosition({ x: 0, y: 0 });
    };

    const onWheel = (e: React.WheelEvent) => {
        const delta = -e.deltaY;
        const zoomFactor = 0.002;
        setScale(Math.min(Math.max(0.5, scale + delta * zoomFactor), 5));
    };

    const onMouseDown = (e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
        setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    };

    const onMouseMove = (e: React.MouseEvent) => {
        if (isDragging) {
            e.preventDefault();
            setPosition({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }
    };

    return (
        <div className="h-full flex flex-col bg-white rounded-[3rem] border border-brand-gold/10 shadow-2xl overflow-hidden">
            <div className="px-8 py-6 border-b border-brand-beige flex justify-between items-center bg-white z-10">
                <div className="flex items-center gap-5">
                    <button onClick={onBack} className="p-3 bg-brand-beige hover:bg-brand-gold hover:text-brand-charcoal rounded-full transition-all text-brand-gold shadow-sm">
                        <RotateCcw className="w-5 h-5" />
                    </button>
                    <div>
                        <h2 className="font-serif font-bold text-brand-charcoal text-2xl">{channel.name}</h2>
                        <p className="text-[10px] text-brand-gold font-bold uppercase tracking-[0.2em] mt-1">Refined Visualization Result</p>
                    </div>
                </div>
                {channel.result && (
                    <button
                        onClick={onDownload}
                        className="flex items-center gap-3 px-8 py-3 text-xs font-bold text-white bg-brand-charcoal hover:bg-brand-gold hover:text-brand-charcoal rounded-full transition-all border border-brand-gold/20 shadow-xl"
                    >
                        <Download className="w-4 h-4" />
                        Download Portfolio Piece
                    </button>
                )}
            </div>

            <div 
                className="flex-1 relative bg-brand-beige overflow-hidden flex items-center justify-center touch-none" 
                onWheel={onWheel}
                onMouseDown={onMouseDown}
                onMouseMove={onMouseMove}
                onMouseUp={() => setIsDragging(false)}
                onMouseLeave={() => setIsDragging(false)}
                style={{ cursor: isDragging ? 'grabbing' : scale > 1 ? 'grab' : 'default' }}
            >
                {channel.result ? (
                    <>
                        <div 
                            className="relative transition-transform duration-75 ease-out origin-center will-change-transform"
                            style={{ transform: `translate(${position.x}px, ${position.y}px) scale(${scale})` }}
                        >
                            <div className="premium-shadow rounded-[2rem] overflow-hidden bg-white p-3 border-8 border-white/50">
                                <img
                                    src={channel.result.imageUrl}
                                    alt="Generated"
                                    className="max-w-full max-h-[65vh] object-contain block pointer-events-none select-none"
                                    draggable={false}
                                />
                            </div>
                        </div>
                        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-brand-charcoal text-white rounded-full shadow-2xl p-2 flex items-center gap-4 z-20 border border-brand-gold/20" onMouseDown={e => e.stopPropagation()}>
                            <button onClick={handleZoomOut} className="p-3 hover:bg-white/10 rounded-full transition-colors text-brand-gold"><ZoomOut className="w-5 h-5" /></button>
                            <div className="h-6 w-px bg-white/20"></div>
                            <button onClick={handleResetZoom} className="px-4 py-1 text-xs font-bold font-mono tracking-widest text-brand-gold">{Math.round(scale * 100)}%</button>
                            <div className="h-6 w-px bg-white/20"></div>
                            <button onClick={handleZoomIn} className="p-3 hover:bg-white/10 rounded-full transition-colors text-brand-gold"><ZoomIn className="w-5 h-5" /></button>
                        </div>
                    </>
                ) : (
                    <div className="font-serif italic text-stone-300 text-xl">Empty Result Layer</div>
                )}
            </div>
        </div>
    );
};