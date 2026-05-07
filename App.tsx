import React, { useState, useEffect, useRef } from 'react';
import { ImageUploader } from './components/ImageUploader';
import { GeneratedView } from './components/GeneratedView';
import { 
  Wand2, Settings2, Trash2, Loader2, FileText, Plus, Save, X, 
  Brain, Database, History, Sparkles, UserCircle, BookOpen,
  CheckSquare, Square, PlusCircle, Key, Languages, Pause, Play,
  ChevronDown, ChevronUp
} from './components/Icons';
import { generateEditedImage, generateImageDescription, rewritePrompt } from './services/geminiService';
import { dbService, MAX_STORAGE_BYTES } from './services/dbService';
import { ImageAttachment, UIAspRatioOption, Resolution, GeneratedResult, ModelType, SupportedAspectRatio, PromptTemplate, HistoryItem, ProcessingChannel } from './types';

const API_SUPPORTED_ASPECT_RATIOS = new Set<SupportedAspectRatio>([
  '1:1', '3:4', '4:3', '9:16', '16:9'
]);

const DEFAULT_PROMPT = `1.画面重绘，删除画面中的水印。`;
const BG_REMOVAL_PROMPT = `保留整体产品造型材质，颜色。光影，造型不变，准确识别并不改变产品按钮以及标识，生成白背景，生成1%产品底部浅灰阴影。背景不要出现灰度的背景，必须为白色背景。`;
const MATERIAL_SWAP_PROMPT = `图1的全部产品套用图2的 材质，保留图1整体细节与外观，保留产品比例与透视不变。 光影，造型不变，生成1%浅灰阴影。 The product in Figure 1 adopts the material of Figure 2, retaining the overall details and appearance of Figure 1, while keeping the product's proportion and perspective unchanged. Light and shadow, the shape remains unchanged, generating a 1% light gray shadow.`;
const FURNITURE_FUSION_PROMPT = `将窗口1沙发置入到窗口2的场景中，保持窗口1产品不变。删除窗口2左下角、右下角单人沙发、地毯上茶几，按沙发调性更换挂画、边角茶几配饰，地毯为简单款式且完全下压于沙发，自然柔和光线`;

const DEFAULT_ROLE = "Professional Interior Designer";
const MAX_TEMPLATES = 20; 

const INITIAL_CHANNELS: ProcessingChannel[] = [{
    id: 1,
    name: `产品通道 1`,
    images: [],
    isEnabled: true,
    isCollapsed: false,
    status: 'idle',
    result: null,
    error: undefined
}];

const App: React.FC = () => {
  const [channels, setChannels] = useState<ProcessingChannel[]>(INITIAL_CHANNELS);
  const [sceneImages, setSceneImages] = useState<ImageAttachment[]>([]);
  const [useSceneContext, setUseSceneContext] = useState(true);
  const [prompt, setPrompt] = useState<string>(DEFAULT_PROMPT);
  
  const [assistantRole, setAssistantRole] = useState(DEFAULT_ROLE);
  const [assistantIdea, setAssistantIdea] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isRewriting, setIsRewriting] = useState(false);
  const [rewriteSuccess, setRewriteSuccess] = useState(false);

  const [aspectRatio, setAspectRatio] = useState<UIAspRatioOption | string>('Auto'); 
  const [resolution, setResolution] = useState<Resolution>('1K');
  const [model, setModel] = useState<ModelType>('gemini-3.1-flash');
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isChannelsCollapsed, setIsChannelsCollapsed] = useState(false);
  const pausedRef = useRef(false);
  
  const [error, setError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [storageUsed, setStorageUsed] = useState(0);

  const [isNamingTemplate, setIsNamingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  useEffect(() => {
    const initData = async () => {
      try {
        await dbService.init();
        refreshTemplates();
        refreshStorageStats();
      } catch (e) {
        console.error("Failed to init DB", e);
      }
    };
    initData();
  }, []);

  useEffect(() => { pausedRef.current = isPaused; }, [isPaused]);

  const refreshTemplates = async () => {
    const t = await dbService.getTemplates();
    const sorted = t.sort((a, b) => b.timestamp - a.timestamp);
    if (sorted.length === 0) {
       const initialPresets: PromptTemplate[] = [
         { id: 'p3', name: '3. 家具融合', content: FURNITURE_FUSION_PROMPT, role: 'Interior Designer', timestamp: Date.now() + 3 },
         { id: 'p2', name: '2. 换材质', content: MATERIAL_SWAP_PROMPT, role: 'CGI Artist', timestamp: Date.now() + 2 },
         { id: 'p1', name: '1. 去背提示词', content: BG_REMOVAL_PROMPT, role: 'Photographer', timestamp: Date.now() + 1 },
         { id: 'p0', name: '起手式', content: DEFAULT_PROMPT, role: DEFAULT_ROLE, timestamp: Date.now() },
       ];
       for (const preset of initialPresets) await dbService.saveTemplate(preset);
       setTemplates(initialPresets);
    } else { setTemplates(sorted); }
  };

  const refreshStorageStats = async () => {
    const stats = await dbService.getStorageStats();
    setStorageUsed(stats.usedBytes);
    setHistoryItems(await dbService.getHistory());
  };

  const getModelDisplayName = () => model.replace('gemini-', '').toUpperCase();

  const handleApiKeySettings = async () => {
    const aiStudio = (window as any).aistudio;
    if (aiStudio) await aiStudio.openSelectKey();
  };

  const handleAuthError = async (err: any) => {
      const msg = err.message || err.toString();
      if (msg.includes('403') || msg.includes('401') || msg.includes('API Key not found')) {
          const aiStudio = (window as any).aistudio;
          if (aiStudio) { await aiStudio.openSelectKey(); return true; }
      }
      return false;
  };

  const updateChannel = (id: number, updates: Partial<ProcessingChannel>) => {
      setChannels(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const addChannel = () => {
    setChannels(prev => {
      const newId = prev.length > 0 ? Math.max(...prev.map(c => c.id)) + 1 : 1;
      return [...prev, {
        id: newId,
        name: `产品通道 ${newId}`,
        images: [],
        isEnabled: true,
        isCollapsed: false,
        status: 'idle',
        result: null,
        error: undefined
      }];
    });
  };

  const removeChannel = (id: number) => {
    setChannels(prev => prev.filter(c => c.id !== id));
  };

  // --- NEW: DISTRIBUTION LOGIC FOR PRODUCT CHANNELS ---
  const handleImagesAddedToChannel = (targetId: number, newImages: ImageAttachment[]) => {
    if (newImages.length === 0) return;

    // If only one image is added, just append it normally to the target channel
    if (newImages.length === 1) {
      setChannels(prev => prev.map(c => 
        c.id === targetId 
          ? { ...c, images: [...c.images, ...newImages], isEnabled: true } 
          : c
      ));
      return;
    }

    // If multiple images are added, distribute them across channels starting from targetId
    setChannels(prev => {
      const newChannels = [...prev];
      const startIndex = newChannels.findIndex(c => c.id === targetId);
      
      newImages.forEach((img, idx) => {
        const currentChannelIdx = startIndex + idx;
        if (currentChannelIdx < newChannels.length) {
          newChannels[currentChannelIdx] = {
            ...newChannels[currentChannelIdx],
            images: [...newChannels[currentChannelIdx].images, img],
            isEnabled: true // Auto-enable the channel when it receives an image
          };
        } else {
          // Create a new channel
          const newId = newChannels.length > 0 ? Math.max(...newChannels.map(c => c.id)) + 1 : 1;
          newChannels.push({
            id: newId,
            name: `产品通道 ${newId}`,
            images: [img],
            isEnabled: true,
            isCollapsed: false,
            status: 'idle',
            result: null,
            error: undefined
          });
        }
      });
      return newChannels;
    });
  };

  const handleLoadTemplate = (t: PromptTemplate) => {
    setPrompt(t.content);
    if (t.role) setAssistantRole(t.role);
    setShowLibrary(false);
  };

  const handleSaveCurrentToLibrary = async () => {
    if (!prompt.trim()) return;
    if (templates.length >= MAX_TEMPLATES) {
        setError(`预设库已满（上限 ${MAX_TEMPLATES} 组），请先删除部分旧预设。`);
        return;
    }
    setIsNamingTemplate(true);
  };

  const confirmSaveTemplate = async () => {
      if (!newTemplateName.trim()) return;
      const newT: PromptTemplate = {
          id: crypto.randomUUID(),
          name: newTemplateName,
          content: prompt,
          role: assistantRole,
          timestamp: Date.now()
      };
      await dbService.saveTemplate(newT);
      setIsNamingTemplate(false);
      setNewTemplateName('');
      refreshTemplates();
  };

  const handleDeleteTemplate = async (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      await dbService.deleteTemplate(id);
      refreshTemplates();
  };

  const handleSmartPrompt = async () => {
    const activeChannel = channels.find(c => c.isEnabled && c.images.length > 0);
    if (!activeChannel && !assistantIdea.trim() && sceneImages.length === 0) {
      setError("Please provide context or images.");
      return;
    }
    setIsThinking(true);
    try {
       const promptResult = await generateImageDescription(assistantRole, assistantIdea, activeChannel?.images || [], sceneImages, () => {});
       setPrompt(promptResult);
    } catch (e: any) {
      if (!(await handleAuthError(e))) setError("Assistant error: " + e.message);
    } finally { setIsThinking(false); }
  };

  const handleRewritePrompt = async () => {
      if (!prompt.trim()) return;
      setIsRewriting(true);
      try {
          const optimized = await rewritePrompt(prompt, () => {});
          setPrompt(optimized);
          setRewriteSuccess(true);
          setTimeout(() => setRewriteSuccess(false), 3000);
      } catch (e: any) { await handleAuthError(e); } finally { setIsRewriting(false); }
  };

  const processChannelGeneration = async (channelId: number) => {
    const channel = channels.find(c => c.id === channelId);
    if (!channel) return;
    
    let finalAspectRatio = aspectRatio;

    if (aspectRatio === 'Auto') {
        const imgCount = channel.images.length;
        if (imgCount > 1) {
            if (imgCount === 2) finalAspectRatio = '16:9';
            else if (imgCount === 3) finalAspectRatio = '4:3';
            else if (imgCount === 4) finalAspectRatio = '1:1';
            else finalAspectRatio = '3:4'; 
        } else {
            const ref = useSceneContext && sceneImages.length > 0 ? sceneImages[0] : (channel.images[0] || null);
            if (ref?.width && ref?.height) {
                const ratio = ref.width / ref.height;
                const supported = [{ id: '1:1', val: 1 }, { id: '3:4', val: 0.75 }, { id: '4:3', val: 1.33 }, { id: '9:16', val: 0.56 }, { id: '16:9', val: 1.77 }];
                finalAspectRatio = supported.reduce((prev, curr) => Math.abs(curr.val - ratio) < Math.abs(prev.val - ratio) ? curr : prev).id as SupportedAspectRatio;
            } else {
                finalAspectRatio = '1:1';
            }
        }
    }

    try {
        const result = await generateEditedImage(prompt, [...channel.images, ...(useSceneContext ? sceneImages : [])], finalAspectRatio, resolution, model, undefined, () => {});
        updateChannel(channelId, { result: { imageUrl: result, prompt, timestamp: Date.now() }, status: 'success' });
        await dbService.saveToHistory({ id: crypto.randomUUID(), imageUrl: result, prompt, model, roleUsed: assistantRole, timestamp: Date.now() });
    } catch (err: any) {
        if (!(await handleAuthError(err))) updateChannel(channelId, { status: 'error', error: err.message });
        throw err;
    }
  };

  const handleGenerate = async () => {
    const active = channels.filter(c => c.isEnabled);
    if (!active.length || !prompt.trim()) { setError("Check your inputs."); return; }
    setIsGenerating(true);
    setError(null);
    setChannels(prev => prev.map(c => c.isEnabled ? { ...c, status: 'waiting' } : c));
    try {
        for (const channel of active) {
            while (pausedRef.current) await new Promise(r => setTimeout(r, 500));
            updateChannel(channel.id, { status: 'generating' });
            try { await processChannelGeneration(channel.id); } catch { /* Continue to next */ }
        }
    } finally { setIsGenerating(false); refreshStorageStats(); }
  };

  const handleReset = () => {
    setChannels(INITIAL_CHANNELS);
    setSceneImages([]);
    setPrompt(DEFAULT_PROMPT);
    setError(null);
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + ['B', 'KB', 'MB', 'GB'][i];
  };

  return (
    <div className="min-h-screen bg-brand-cream text-brand-charcoal font-sans">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-brand-taupe premium-shadow">
        <div className="max-w-[1600px] mx-auto px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-gold-gradient rounded-full flex items-center justify-center shadow-sm">
              <span className="font-serif font-bold text-lg text-white">MW</span>
            </div>
            <div className="flex flex-col">
              <h1 className="font-serif font-bold text-xl tracking-tight leading-none">
                MANWAH | <span className="text-brand-gold">Global AI Visual Studio<span className="text-[0.5em]">（国际）V 1.5</span></span>
              </h1>
              <p className="text-[9px] text-stone-400 tracking-[0.15em] font-bold uppercase mt-1">Premium Furniture & Spatial Visualization</p>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <button onClick={handleApiKeySettings} className="flex items-center gap-2 px-4 py-2 rounded-full border border-brand-gold/20 text-brand-gold text-xs font-bold hover:bg-brand-gold/5 transition-all">
              <Key className="w-3.5 h-3.5" /> <span className="hidden md:inline">API Access</span>
            </button>
            <button onClick={() => setShowHistory(true)} className="flex items-center gap-2 px-4 py-2 rounded-full bg-brand-beige border border-brand-taupe text-xs font-bold text-stone-500">
               <Database className="w-3.5 h-3.5 text-brand-gold" /> {formatBytes(storageUsed)}
            </button>
            <div className="hidden sm:block px-4 py-2 rounded-full bg-brand-charcoal text-white text-[10px] font-bold tracking-widest">{getModelDisplayName()}</div>
          </div>
        </div>
      </header>

      {/* Library/Preset Modal */}
      {showLibrary && (
        <div className="fixed inset-0 z-[100] bg-brand-charcoal/40 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in">
          <div className="bg-white rounded-[2.5rem] w-full max-w-2xl h-[75vh] flex flex-col shadow-2xl overflow-hidden border border-brand-taupe">
             <div className="p-8 border-b border-brand-taupe flex justify-between items-center bg-brand-beige/30">
                <div className="flex flex-col">
                    <h3 className="font-serif font-bold text-2xl text-brand-charcoal">指令预设库</h3>
                    <p className="text-[10px] text-brand-gold font-bold uppercase tracking-widest mt-1">{templates.length} / {MAX_TEMPLATES} 组名额已使用</p>
                </div>
                <button onClick={() => setShowLibrary(false)} className="p-3 hover:bg-brand-taupe/10 rounded-full transition-colors"><X className="w-6 h-6" /></button>
             </div>
             <div className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-3">
                {templates.map(t => (
                  <div key={t.id} onClick={() => handleLoadTemplate(t)} className="p-5 bg-brand-beige/20 hover:bg-brand-beige/50 rounded-[1.5rem] cursor-pointer transition-all border border-transparent hover:border-brand-gold/30 group relative">
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-3">
                        <h4 className="font-bold text-sm text-brand-charcoal">{t.name}</h4>
                        {t.role && <span className="text-[8px] px-2 py-0.5 rounded-full bg-brand-gold/10 text-brand-gold font-bold uppercase tracking-tighter">{t.role}</span>}
                      </div>
                      <button 
                        onClick={(e) => handleDeleteTemplate(t.id, e)} 
                        className="p-2 opacity-0 group-hover:opacity-100 text-stone-300 hover:text-red-400 transition-all rounded-full hover:bg-white"
                        title="删除预设"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-stone-400 line-clamp-2 leading-relaxed italic">"{t.content}"</p>
                  </div>
                ))}
                {templates.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-stone-300 py-20">
                        <BookOpen className="w-12 h-12 mb-4 opacity-20" />
                        <p className="text-sm">暂无保存的预设</p>
                    </div>
                )}
             </div>
          </div>
        </div>
      )}

      {/* Save Template Modal */}
      {isNamingTemplate && (
        <div className="fixed inset-0 z-[110] bg-brand-charcoal/40 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in">
             <div className="bg-white rounded-[2rem] w-full max-w-md p-8 shadow-2xl border border-brand-taupe">
                <h3 className="font-serif font-bold text-xl mb-6">保存指令至预设库</h3>
                <div className="space-y-4">
                    <div>
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-2 block">预设名称</label>
                        <input 
                            autoFocus
                            type="text" 
                            value={newTemplateName} 
                            onChange={(e) => setNewTemplateName(e.target.value)}
                            placeholder="如：意式轻奢客厅融合..."
                            className="w-full p-4 bg-brand-beige/50 border border-brand-taupe rounded-xl text-sm focus:ring-1 focus:ring-brand-gold outline-none transition-all"
                            onKeyDown={(e) => e.key === 'Enter' && confirmSaveTemplate()}
                        />
                    </div>
                    <div className="flex gap-3 pt-4">
                        <button onClick={() => setIsNamingTemplate(false)} className="flex-1 py-3 bg-brand-beige text-stone-500 rounded-xl text-xs font-bold">取消</button>
                        <button onClick={confirmSaveTemplate} className="flex-2 py-3 bg-brand-gold text-white rounded-xl text-xs font-bold shadow-lg shadow-brand-gold/20">确认保存</button>
                    </div>
                </div>
             </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-[1600px] mx-auto px-8 py-8 h-[calc(100vh-5rem)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 h-full">
          
          {/* Sidebar - Control Panel */}
          <div className="lg:col-span-4 flex flex-col gap-6 h-full overflow-y-auto pr-2 custom-scrollbar pb-10">
            
            {/* 1. 产品通道录入 (Window 1) - UPDATED with onAddImages distribution */}
            <div className="sidebar-section premium-shadow">
              <div 
                className="flex items-center justify-between cursor-pointer group select-none"
                onClick={() => setIsChannelsCollapsed(!isChannelsCollapsed)}
              >
                <div className="flex items-center gap-3">
                   <div className="w-7 h-7 rounded-lg bg-brand-gold/10 text-brand-gold flex items-center justify-center text-xs font-bold">1</div>
                   <h3 className="font-serif font-bold text-base">产品通道录入 <span className="text-stone-300 font-sans font-normal text-xs ml-1">Furniture Inputs</span></h3>
                </div>
                {isChannelsCollapsed ? <ChevronDown className="w-5 h-5 text-stone-300 group-hover:text-brand-gold" /> : <ChevronUp className="w-5 h-5 text-stone-300 group-hover:text-brand-gold" />}
              </div>
              
              {!isChannelsCollapsed && (
                <div className="mt-6 space-y-4 animate-fade-in">
                  <div className="px-2 py-1 bg-brand-gold/5 border border-brand-gold/10 rounded-lg mb-2">
                     <p className="text-[9px] text-brand-gold font-bold uppercase tracking-widest text-center">批量录入技巧：框选 6 张图可自动分流至 6 个独立窗口</p>
                  </div>
                  {channels.map(channel => (
                    <div key={channel.id} className={`p-4 rounded-2xl border transition-all ${channel.isEnabled ? 'bg-white border-brand-taupe shadow-sm' : 'bg-brand-beige border-transparent opacity-50'}`}>
                      <ImageUploader 
                        title={channel.name} 
                        images={channel.images} 
                        onImagesChange={imgs => updateChannel(channel.id, { images: imgs })}
                        onAddImages={newImgs => handleImagesAddedToChannel(channel.id, newImgs)} // New Batch Logic
                        maxFiles={6} 
                        enabled={channel.isEnabled}
                        onToggle={val => updateChannel(channel.id, { isEnabled: val })}
                        isCollapsed={channel.isCollapsed}
                        onCollapse={() => updateChannel(channel.id, { isCollapsed: !channel.isCollapsed })}
                        onRemove={() => removeChannel(channel.id)}
                      />
                    </div>
                  ))}
                  <button 
                    onClick={addChannel}
                    className="w-full py-3 mt-2 border-2 border-dashed border-brand-taupe rounded-2xl text-stone-400 hover:text-brand-gold hover:border-brand-gold hover:bg-brand-gold/5 transition-all flex items-center justify-center gap-2 font-bold text-xs tracking-widest uppercase"
                  >
                    <Plus className="w-4 h-4" /> 添加产品通道
                  </button>
                </div>
              )}
            </div>

            {/* 2. 空间场景 (Window 2) */}
            <div className="sidebar-section premium-shadow">
              <div className="flex items-center gap-3 mb-6">
                 <div className="w-7 h-7 rounded-lg bg-brand-gold/10 text-brand-gold flex items-center justify-center text-xs font-bold">2</div>
                 <h3 className="font-serif font-bold text-base">空间场景录入 <span className="text-stone-300 font-sans font-normal text-xs ml-1">Scene Context</span></h3>
              </div>
              <ImageUploader title="场景图上传 (Window 2)" images={sceneImages} onImagesChange={setSceneImages} maxFiles={3} enabled={useSceneContext} onToggle={setUseSceneContext} />
            </div>

            {/* 3. 设计指令 (Window 3) */}
            <div className="sidebar-section premium-shadow space-y-4">
              <div className="flex items-center justify-between mb-2">
                 <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-brand-gold/10 text-brand-gold flex items-center justify-center text-xs font-bold">3</div>
                    <h3 className="font-serif font-bold text-base">设计逻辑指令 <span className="text-stone-300 font-sans font-normal text-xs ml-1">Design Logic</span></h3>
                 </div>
                 <div className="flex items-center gap-1">
                    <button onClick={() => setShowLibrary(true)} className="p-2 text-brand-gold hover:bg-brand-beige rounded-full transition-colors" title="指令预设库"><BookOpen className="w-4 h-4" /></button>
                 </div>
              </div>
              <div className="relative">
                <textarea 
                  value={prompt} onChange={e => setPrompt(e.target.value)} 
                  className="w-full h-40 p-5 text-xs bg-brand-beige/40 border border-brand-taupe rounded-[1.5rem] focus:ring-1 focus:ring-brand-gold transition-all resize-none font-medium leading-relaxed"
                  placeholder="请输入详细的设计逻辑与材质要求..."
                />
                <div className="absolute bottom-4 right-4 flex gap-2">
                   <button 
                     onClick={() => setPrompt('')} 
                     className="p-2.5 bg-white/80 backdrop-blur-sm rounded-xl shadow-sm text-stone-300 hover:text-red-400 hover:scale-110 transition-all border border-brand-taupe/30"
                     title="清除当前指令"
                   >
                     <Trash2 className="w-4 h-4" />
                   </button>
                   <button 
                     onClick={handleSaveCurrentToLibrary} 
                     className="p-2.5 bg-white/80 backdrop-blur-sm rounded-xl shadow-sm text-brand-gold/60 hover:text-brand-gold hover:scale-110 transition-all border border-brand-taupe/30"
                     title="保存为预设 (上限20组)"
                   >
                     <Save className="w-4 h-4" />
                   </button>
                   <button 
                     onClick={handleRewritePrompt} 
                     className="p-2.5 bg-white/80 backdrop-blur-sm rounded-xl shadow-sm text-brand-gold hover:scale-110 transition-transform" 
                     title="智能翻译/重写"
                   >
                     <Languages className="w-4 h-4" />
                   </button>
                </div>
              </div>
              
              <div className="pt-4 border-t border-brand-taupe">
                 <div className="flex gap-3">
                    <input type="text" value={assistantRole} onChange={e => setAssistantRole(e.target.value)} placeholder="设计师身份" className="flex-1 p-3 text-xs bg-brand-beige/40 border border-brand-taupe rounded-xl outline-none" />
                    <button onClick={handleSmartPrompt} className="px-6 py-3 bg-brand-charcoal text-white rounded-xl text-xs font-bold shadow-md hover:bg-brand-gold transition-colors flex items-center gap-2">
                       {isThinking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                       <span>AI 解析</span>
                    </button>
                 </div>
              </div>
            </div>

            {/* Rendering Configuration */}
            <div className="sidebar-section premium-shadow space-y-4">
               <label className="text-[10px] font-bold tracking-[0.2em] text-stone-400 uppercase">渲染引擎配置</label>
               <div className="grid grid-cols-3 gap-2">
                 {(['1K', '2K', '4K'] as const).map(r => (
                   <button key={r} onClick={() => setResolution(r)} className={`py-2 rounded-xl text-[10px] font-bold border transition-all ${resolution === r ? 'bg-brand-gold text-white border-brand-gold shadow-lg shadow-brand-gold/10' : 'border-brand-taupe text-stone-400 hover:border-brand-gold/30'}`}>{r}</button>
                 ))}
               </div>
               <div className="grid grid-cols-4 gap-2">
                 <button onClick={() => setAspectRatio('Auto')} className={`py-2 rounded-xl text-[10px] font-bold border transition-all ${aspectRatio === 'Auto' ? 'bg-brand-charcoal text-white border-brand-charcoal shadow-lg' : 'border-brand-taupe text-stone-400 hover:border-brand-charcoal/30'}`}>Auto 智能分布</button>
                 {(['1:1', '16:9', '9:16'] as const).map(r => (
                   <button key={r} onClick={() => setAspectRatio(r)} className={`py-2 rounded-xl text-[10px] font-bold border transition-all ${aspectRatio === r ? 'bg-brand-charcoal text-white border-brand-charcoal shadow-lg' : 'border-brand-taupe text-stone-400 hover:border-brand-charcoal/30'}`}>{r}</button>
                 ))}
               </div>
            </div>

            {error && <div className="p-4 bg-red-50 text-red-500 text-[10px] font-bold rounded-xl border border-red-100 animate-fade-in">{error}</div>}

            {/* Persistent Action Bar */}
            <div className="sticky bottom-0 bg-brand-cream/90 backdrop-blur-md pt-4 flex gap-4">
               <button onClick={handleReset} className="p-5 rounded-2xl bg-white border border-brand-taupe text-stone-300 hover:text-red-400 transition-colors shadow-sm" title="Reset All"><Trash2 className="w-6 h-6" /></button>
               {isGenerating ? (
                 <button onClick={() => setIsPaused(!isPaused)} className="flex-1 bg-brand-charcoal text-white rounded-2xl font-serif font-bold text-lg shadow-xl flex items-center justify-center gap-3">
                   {isPaused ? <><Play className="w-6 h-6" /> 继续队列</> : <><Pause className="w-6 h-6" /> 暂停渲染</>}
                 </button>
               ) : (
                 <button onClick={handleGenerate} className="flex-1 bg-gold-gradient text-white rounded-[1.5rem] font-serif font-bold text-xl shadow-lg shadow-brand-gold/30 flex items-center justify-center gap-4 hover:scale-[1.01] active:scale-95 transition-all">
                    <Wand2 className="w-7 h-7" /> 开启智能可视化
                 </button>
               )}
            </div>
          </div>

          {/* Result Visualization Canvas */}
          <div className="lg:col-span-8 h-full">
            <GeneratedView channels={channels} isGenerating={isGenerating} />
          </div>

        </div>
      </main>
    </div>
  );
};

export default App;
