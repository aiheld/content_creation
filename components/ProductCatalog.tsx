

import React, { useState, useMemo } from 'react';
import { HistoryItem } from '../types';
import { Button } from './ui/Button';
import { IconSearch, IconCalendar, IconTrash, IconEye, IconExternalLink, IconSparkles, IconRefresh, IconClose } from './ui/Icons';
import { ContentDetailModal } from './ContentDetailModal';
import { regenerateWithMarketDemand, saveHistoryItem } from '../services/geminiService';

interface ProductCatalogProps {
  history: HistoryItem[];
  onDelete: (id: string) => void;
  onRefresh: () => void;
}

export const ProductCatalog: React.FC<ProductCatalogProps> = ({ history, onDelete, onRefresh }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItem, setSelectedItem] = useState<HistoryItem | null>(null);
  const [regenerateItem, setRegenerateItem] = useState<HistoryItem | null>(null);
  const [marketDemand, setMarketDemand] = useState('');
  const [isRegenerating, setIsRegenerating] = useState(false);

  const filteredHistory = useMemo(() => {
    return history.filter(item => 
      item.input.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.input.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.input.category.toLowerCase().includes(searchTerm.toLowerCase())
    ).sort((a, b) => b.timestamp - a.timestamp);
  }, [history, searchTerm]);

  const handleRegenerate = async () => {
    if(!regenerateItem || !marketDemand) return;
    setIsRegenerating(true);
    try {
        const newContent = await regenerateWithMarketDemand(regenerateItem.input, marketDemand);
        
        // Save as new history item
        await saveHistoryItem({
            id: `regen-${Date.now()}`,
            timestamp: Date.now(),
            input: { ...regenerateItem.input, features: regenerateItem.input.features + `\n(Optimized for: ${marketDemand})` },
            result: newContent
        });

        // Close and Refresh
        setRegenerateItem(null);
        setMarketDemand('');
        onRefresh(); // Trigger parent refresh
    } catch (e) {
        alert("Failed to regenerate content.");
    } finally {
        setIsRegenerating(false);
    }
  };

  return (
    <div className="animate-fadeIn space-y-6">
      
      {/* Regeneration Modal */}
      {regenerateItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 relative">
                  <button 
                    onClick={() => setRegenerateItem(null)}
                    className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
                  >
                      <IconClose size={20} />
                  </button>
                  
                  <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center">
                          <IconRefresh size={20} />
                      </div>
                      <h3 className="text-lg font-bold text-slate-800">Market Demand Update</h3>
                  </div>

                  <p className="text-sm text-slate-500 mb-4">
                      Updating content for: <span className="font-semibold text-slate-700">{regenerateItem.input.productName}</span>
                  </p>
                  
                  <div className="space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">New Market Trend / Demand</label>
                          <textarea 
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-slate-800"
                              placeholder="e.g. 'Make it appeal to Gen-Z for Back to School season' or 'Focus on Black Friday Discounts'"
                              rows={3}
                              value={marketDemand}
                              onChange={(e) => setMarketDemand(e.target.value)}
                          />
                      </div>
                      <Button 
                        className="w-full" 
                        onClick={handleRegenerate} 
                        isLoading={isRegenerating}
                        disabled={!marketDemand.trim()}
                        leftIcon={<IconSparkles size={16}/>}
                      >
                          Regenerate Content
                      </Button>
                  </div>
              </div>
          </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
           <h2 className="text-xl font-bold text-slate-800">Product Catalog</h2>
           <p className="text-sm text-slate-500">History of all AI-generated content</p>
        </div>
        <div className="relative w-full sm:w-72">
           <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
             <IconSearch className="text-slate-400" />
           </div>
           <input
             type="text"
             placeholder="Search by name, brand..."
             className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all shadow-sm"
             value={searchTerm}
             onChange={(e) => setSearchTerm(e.target.value)}
           />
        </div>
      </div>

      {history.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
               <IconSparkles className="w-8 h-8 text-slate-300" />
            </div>
            <h3 className="text-lg font-bold text-slate-700 mb-1">No history yet</h3>
            <p className="text-slate-500 max-w-xs mx-auto">
               Generated content from Single or Bulk mode will automatically appear here.
            </p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
           No products found matching "{searchTerm}"
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
           {filteredHistory.map((item) => (
             <div key={item.id} className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col overflow-hidden group">
                <div className="p-5 flex-1 space-y-3">
                   <div className="flex justify-between items-start">
                      <span className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 rounded">
                         {item.input.category || 'Uncategorized'}
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 bg-slate-50 px-2 py-1 rounded-full">
                         <IconCalendar size={10} />
                         {new Date(item.timestamp).toLocaleDateString()}
                      </span>
                   </div>

                   <div>
                      <h3 className="font-bold text-slate-800 line-clamp-1 group-hover:text-primary-600 transition-colors" title={item.input.productName}>
                        {item.input.productName}
                      </h3>
                      <p className="text-xs text-slate-500">{item.input.brand}</p>
                   </div>

                   <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-2">
                       <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className={`w-2 h-2 rounded-full ${item.input.channel ? 'bg-orange-400' : 'bg-slate-300'}`}></span>
                          {item.input.channel || 'General'}
                       </div>
                       <p className="text-xs text-slate-600 line-clamp-2 font-medium italic">
                          "{item.result.title}"
                       </p>
                   </div>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center gap-2">
                   <div className="flex gap-1">
                       <button 
                          onClick={() => onDelete(item.id)}
                          className="text-slate-400 hover:text-red-500 transition-colors p-1.5 hover:bg-red-50 rounded-lg"
                          title="Delete"
                       >
                          <IconTrash size={16} />
                       </button>
                       <button 
                          onClick={() => setRegenerateItem(item)}
                          className="text-slate-400 hover:text-indigo-600 transition-colors p-1.5 hover:bg-indigo-50 rounded-lg"
                          title="Regenerate for Market Demand"
                       >
                          <IconRefresh size={16} />
                       </button>
                   </div>
                   <Button 
                      size="sm" 
                      variant="outline" 
                      className="bg-white"
                      onClick={() => setSelectedItem(item)}
                      leftIcon={<IconExternalLink size={14} />}
                   >
                      View
                   </Button>
                </div>
             </div>
           ))}
        </div>
      )}

      {selectedItem && (
        <ContentDetailModal 
           isOpen={!!selectedItem}
           onClose={() => setSelectedItem(null)}
           input={selectedItem.input}
           content={selectedItem.result}
        />
      )}
    </div>
  );
};
