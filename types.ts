
export interface ImageAttachment {
  id: string;
  file: File;
  previewUrl: string;
  base64Data: string; // Raw base64 without prefix
  mimeType: string;
  width: number;
  height: number;
}

export type SupportedAspectRatio = '1:1' | '3:4' | '4:3' | '9:16' | '16:9'; 
export type UIAspRatioOption = SupportedAspectRatio | 'Auto' | '8:5' | '21:9' | '2:1' | 'Custom'; 

export type Resolution = '1K' | '2K' | '4K';
export type ModelType =
  | 'gemini-3.1-flash'
  | 'gemini-3-pro'
  | 'gemini-2.5-pro'
  | 'gemini-2.5-flash'
  | 'gemini-3-flash';

export interface GenerationConfig {
  prompt: string;
  aspectRatio: UIAspRatioOption | string; 
  resolution: Resolution;
  model: ModelType;
  seed?: number;
}

export interface GeneratedResult {
  imageUrl: string;
  prompt: string;
  timestamp: number;
}

export type ChannelStatus = 'idle' | 'waiting' | 'generating' | 'success' | 'error';

export interface ProcessingChannel {
  id: number;
  name: string;
  images: ImageAttachment[];
  isEnabled: boolean;
  isCollapsed?: boolean;
  status: ChannelStatus;
  result: GeneratedResult | null;
  error?: string;
}

// New Types for Storage and Templates
export interface PromptTemplate {
  id: string;
  name: string;
  content: string;
  role?: string; // Saved role context
  timestamp: number;
}

export interface HistoryItem {
  id: string;
  imageUrl: string; // Base64
  prompt: string;
  roleUsed?: string;
  model: ModelType;
  timestamp: number;
  size: number; // Size in bytes
}

export interface StorageStats {
  usedBytes: number;
  fileCount: number;
}
