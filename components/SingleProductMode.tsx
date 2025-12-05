import React, { useState } from 'react';
import { generateProductContent } from '../services/geminiService';
import { ProductInput, GeneratedContent, CATEGORIES, CHANNELS, TONES, LANGUAGES, HistoryItem } from '../types';
import { Button } from './ui/Button';
import { Input, Select, TextArea, ImageUpload } from './ui/Input';
import { IconSparkles, IconTitle } from './ui/Icons';
import { ProductContentPreview } from './ProductContentPreview';
import { ValidationModal } from './ValidationModal';

interface SingleProductModeProps {
  addToHistory: (item: HistoryItem) => void;
}

export const SingleProductMode: React.FC<SingleProductModeProps> = ({ addToHistory }) => {
  const [input, setInput] = useState<ProductInput>({
    productName: '',
    brand: '',
    category: '',
    features: '',
    channel: '',
    tone: '',
    language: 'English (US)',
    imageBase64: null,
    imageMimeType: null,
  });

  const [content, setContent] = useState<GeneratedContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Validation State
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleInputChange = (field: keyof ProductInput, value: string) => {
    setInput(prev => ({ ...prev, [field]: value }));
  };

  const handleImageSelected = (base64: string, mimeType: string) => {
    setInput(prev => ({ ...prev, imageBase64: base64, imageMimeType: mimeType }));
  };

  const handleImageRemoved = () => {
    setInput(prev => ({ ...prev, imageBase64: null, imageMimeType: null }));
  };

  const handleGenerate = async () => {
    if (!input.productName) {
      setError("Please enter a product name to get started.");
      return;
    }
    setError(null);
    setValidationError(null);
    setLoading(true);
    try {
      const result = await generateProductContent(input);
      setContent(result);
      
      // Auto-save to history
      addToHistory({
        id: `single-${Date.now()}`,
        timestamp: Date.now(),
        input: { ...input }, // Clone to avoid ref issues
        result: result
      });

    } catch (err: any) {
      if (err.message && err.message.startsWith("VALIDATION_ERROR:")) {
          setValidationError(err.message.replace("VALIDATION_ERROR: ", ""));
      } else {
          setError(err.message || "Failed to generate content. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn">
        
        {/* Validation Modal Popup */}
        <ValidationModal 
            isOpen={!!validationError}
            onClose={() => setValidationError(null)}
            reason={validationError || ""}
        />

        {/* Left Panel - Inputs */}
        <div className="lg:col-span-4 space-y-6">
        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 p-6 relative overflow-hidden">
            {/* Decorative background accent */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary-50 rounded-full blur-3xl -z-10 opacity-60 pointer-events-none"></div>

            <h2 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-primary-600 rounded-full"></span>
            Input Details
            </h2>
            
            <div className="space-y-5">
            <ImageUpload 
                label="Product Image (Optional)"
                currentImage={input.imageBase64}
                onImageSelected={handleImageSelected}
                onImageRemoved={handleImageRemoved}
            />

            <Input 
                label="Product Name" 
                placeholder="e.g. Wireless Noise Cancelling Headphones"
                value={input.productName}
                onChange={(e) => handleInputChange('productName', e.target.value)}
            />
            <Input 
                label="Brand Name" 
                placeholder="e.g. SoundWave"
                value={input.brand}
                onChange={(e) => handleInputChange('brand', e.target.value)}
            />
            
            <div className="grid grid-cols-2 gap-4">
                <Select 
                label="Category" 
                options={CATEGORIES}
                placeholder="Category"
                value={input.category}
                onChange={(e) => handleInputChange('category', e.target.value)}
                />
                <Select 
                label="Language" 
                options={LANGUAGES} 
                placeholder="Language"
                value={input.language}
                onChange={(e) => handleInputChange('language', e.target.value)}
                />
            </div>

            <TextArea 
                label="Key Features & Specs" 
                placeholder="- 40hr Battery Life&#10;- Active Noise Cancellation&#10;- Memory Foam Earcups"
                value={input.features}
                onChange={(e) => handleInputChange('features', e.target.value)}
            />

            <div className="grid grid-cols-2 gap-4">
                <Select 
                label="Channel" 
                options={CHANNELS} 
                placeholder="Target Channel"
                value={input.channel}
                onChange={(e) => handleInputChange('channel', e.target.value)}
                />
                <Select 
                label="Tone" 
                options={TONES} 
                placeholder="Tone of Voice"
                value={input.tone}
                onChange={(e) => handleInputChange('tone', e.target.value)}
                />
            </div>
            </div>

            {error && (
            <div className="mt-6 p-4 bg-red-50 text-red-700 text-sm rounded-xl border border-red-100 flex items-start gap-3">
                <svg className="w-5 h-5 text-red-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                <span>{error}</span>
            </div>
            )}

            <div className="mt-8 pt-6 border-t border-slate-100">
            <Button 
                className="w-full h-12 text-lg shadow-primary-500/25" 
                size="lg" 
                onClick={handleGenerate} 
                isLoading={loading}
                leftIcon={<IconSparkles size={20} />}
            >
                Generate Content
            </Button>
            <p className="text-center text-xs text-slate-400 mt-3">Powered by Google Gemini 2.5 Flash</p>
            </div>
        </div>
        </div>

        {/* Right Panel - Output */}
        <div className="lg:col-span-8 space-y-6">
          <div className="h-[900px]">
            {loading ? (
                // Modern Skeleton Loading
                <div className="h-full bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 p-8 space-y-8 animate-pulse">
                  <div className="space-y-4">
                      <div className="h-6 bg-slate-200 rounded-full w-1/3"></div>
                      <div className="h-4 bg-slate-200 rounded w-full"></div>
                      <div className="h-4 bg-slate-200 rounded w-5/6"></div>
                  </div>
                  <div className="h-48 bg-slate-200 rounded-xl"></div>
                  <div className="space-y-3">
                      <div className="h-4 bg-slate-200 rounded w-full"></div>
                      <div className="h-4 bg-slate-200 rounded w-full"></div>
                      <div className="h-4 bg-slate-200 rounded w-3/4"></div>
                  </div>
                </div>
            ) : !content ? (
                // Improved Empty State
                <div className="h-full bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 flex flex-col items-center justify-center text-center p-8">
                  <div className="relative mb-6 group">
                      <div className="absolute inset-0 bg-primary-200 rounded-full blur-xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
                      <div className="relative w-24 h-24 bg-white rounded-2xl shadow-lg border border-slate-100 flex items-center justify-center rotate-3 transition-transform group-hover:rotate-6 duration-300">
                              <IconSparkles className="w-10 h-10 text-primary-500" />
                      </div>
                      <div className="absolute -top-2 -right-2 w-10 h-10 bg-white rounded-lg shadow-md border border-slate-100 flex items-center justify-center -rotate-6">
                          <IconTitle className="w-5 h-5 text-indigo-500" />
                      </div>
                  </div>
                  <h3 className="text-xl font-bold text-slate-800 mb-2">Unlock AI-Powered Content</h3>
                  <p className="max-w-md mx-auto text-slate-500 leading-relaxed mb-8">
                      Upload a product image or enter details to generate optimized titles, descriptions, and SEO tags instantly.
                  </p>
                  <Button 
                      variant="outline" 
                      onClick={() => document.querySelector('input')?.focus()}
                      className="border-dashed"
                  >
                      Start by typing details
                  </Button>
                </div>
            ) : (
                // Use the reusable component
                <ProductContentPreview 
                   content={content} 
                   input={input} 
                   onRegenerate={handleGenerate}
                   isLoading={loading}
                />
            )}
          </div>
        </div>
    </div>
  );
};