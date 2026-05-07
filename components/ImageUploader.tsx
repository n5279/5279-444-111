import React, { useRef, useState } from 'react';
import { ImageAttachment } from '../types';
import { Upload, X, ImageIcon, ChevronDown, ChevronUp, Trash2 } from './Icons';

interface ImageUploaderProps {
  images: ImageAttachment[];
  onImagesChange: (images: ImageAttachment[]) => void;
  onAddImages?: (newImages: ImageAttachment[]) => void; // New optional callback for batch distribution
  title: string;
  maxFiles: number;
  enabled?: boolean;
  onToggle?: (enabled: boolean) => void;
  isCollapsed?: boolean;
  onCollapse?: () => void;
  onRemove?: () => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({ 
  images, 
  onImagesChange, 
  onAddImages,
  title, 
  maxFiles,
  enabled = true,
  onToggle,
  isCollapsed = false,
  onCollapse,
  onRemove
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (selectedFiles: FileList | File[]) => {
    const currentCount = images.length;
    const availableSlots = onAddImages ? 6 : maxFiles - currentCount; // If distributing, allow up to full range
    
    if (availableSlots <= 0 && !onAddImages) return;

    const files: File[] = Array.from(selectedFiles).slice(0, 6) as File[];
    const newImages: ImageAttachment[] = [];

    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;

      try {
        const { base64Data, previewUrl, width, height } = await processFile(file);
        newImages.push({
          id: crypto.randomUUID(),
          file,
          previewUrl,
          base64Data,
          mimeType: file.type,
          width,
          height
        });
      } catch (err: any) {
        console.error("Error processing file", file.name, err);
      }
    }

    // If batch distribution is available, use it, otherwise normal update
    if (onAddImages && newImages.length > 0) {
      onAddImages(newImages);
    } else {
      onImagesChange([...images, ...newImages].slice(0, maxFiles));
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(e.target.files);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (enabled) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (enabled && e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const processFile = (file: File): Promise<{ base64Data: string; previewUrl: string; width: number; height: number }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        const base64Data = result.split(',')[1];
        
        const img = new Image();
        img.onload = () => {
             resolve({ 
                 base64Data, 
                 previewUrl: result, 
                 width: img.width, 
                 height: img.height 
             });
        };
        img.onerror = () => {
             resolve({ 
                 base64Data, 
                 previewUrl: result, 
                 width: 0, 
                 height: 0 
             });
        };
        img.src = result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (id: string) => {
    onImagesChange(images.filter((img) => img.id !== id));
  };

  const isMaxReached = images.length >= maxFiles;
  const isEnabled = enabled;

  return (
    <div className={`space-y-3 transition-all duration-300 ${isEnabled ? 'opacity-100' : 'opacity-60'}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <label className={`text-sm font-semibold flex items-center gap-2 ${isEnabled ? 'text-brand-charcoal' : 'text-stone-400'}`}>
            <ImageIcon className={`w-4 h-4 ${isEnabled ? 'text-brand-gold' : 'text-stone-300'}`} />
            {title}
          </label>
          {onToggle && (
            <button
                onClick={() => onToggle(!isEnabled)}
                type="button"
                className={`relative inline-flex h-4 w-8 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isEnabled ? 'bg-brand-gold' : 'bg-stone-300'}`}
            >
                <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${isEnabled ? 'translate-x-4' : 'translate-x-0'}`}
                />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-bold tracking-widest ${isMaxReached ? 'text-brand-gold' : 'text-stone-400'} ${!isEnabled ? 'invisible' : ''}`}>
            {images.length} / {maxFiles}
          </span>
          {onCollapse && (
            <button onClick={onCollapse} className="p-1 text-stone-400 hover:text-brand-gold transition-colors" title={isCollapsed ? "展开" : "折叠"}>
              {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          )}
          {onRemove && (
            <button onClick={onRemove} className="p-1 text-stone-400 hover:text-red-400 transition-colors" title="删除通道">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {!isCollapsed && (
        <div 
          className={`grid grid-cols-3 gap-2.5 w-full min-h-[100px] transition-all duration-300 ${!isEnabled ? 'pointer-events-none grayscale opacity-80' : ''} ${isDragging ? 'scale-[1.02]' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
        {/* Upload Button Area - Optimized for Batch */}
        {!isMaxReached && (
          <button
            onClick={() => fileInputRef.current?.click()}
            className={`col-span-1 h-24 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all group ${isDragging ? 'border-brand-gold bg-brand-gold/5' : 'border-brand-taupe bg-brand-beige/30 hover:bg-brand-beige hover:border-brand-gold/40'}`}
            disabled={!isEnabled}
          >
            <Upload className={`w-5 h-5 mb-2 transition-transform group-hover:scale-110 ${isDragging ? 'text-brand-gold animate-bounce' : 'text-stone-300 group-hover:text-brand-gold'}`} />
            <span className="text-[9px] font-bold text-stone-400 group-hover:text-brand-gold uppercase tracking-tighter">批量上传</span>
          </button>
        )}

        {/* Large drop zone hint when empty */}
        {images.length === 0 && !isDragging && (
           <div className="col-span-2 flex flex-col justify-center px-4 pointer-events-none">
              <p className="text-[10px] text-stone-300 font-medium leading-tight">支持框选录入 6 张本地图片<br/>自动分流至 6 个独立窗口</p>
           </div>
        )}

        {/* Image Previews */}
        {images.map((img) => (
          <div 
            key={img.id} 
            className="relative group h-24 w-full rounded-2xl overflow-hidden border border-brand-taupe bg-white shadow-sm cursor-zoom-in"
            onClick={() => setPreviewUrl(img.previewUrl)}
          >
            <img
              src={img.previewUrl}
              alt="Reference"
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-brand-charcoal/20 opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                removeImage(img.id);
              }}
              className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-white/90 text-brand-charcoal shadow-md opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white transition-all transform hover:scale-110"
              disabled={!isEnabled}
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </div>
        ))}
      </div>
      )}

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept="image/*"
        multiple={true} // ALWAYS MULTIPLE
        className="hidden"
        disabled={!isEnabled}
      />

      {/* Full Screen Preview Modal */}
      {previewUrl && (
        <div 
          className="fixed inset-0 z-[100] bg-brand-charcoal/95 backdrop-blur-md flex items-center justify-center p-8 animate-fade-in"
          onClick={() => setPreviewUrl(null)}
        >
          <button 
            className="absolute top-8 right-8 p-3 text-white/50 hover:text-white hover:bg-white/10 rounded-full transition-all z-10"
            onClick={() => setPreviewUrl(null)}
          >
            <X className="w-8 h-8" />
          </button>
          <img 
            src={previewUrl} 
            alt="Preview" 
            className="max-w-full max-h-full object-contain rounded-3xl shadow-2xl border-4 border-white/10"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};