import React from 'react';
import { Globe } from 'lucide-react';

export const GroundingSources = ({ metadata }: { metadata?: any }) => {
  const chunks = metadata?.groundingChunks;
  if (!chunks || chunks.length === 0) return null;

  return (
    <div className="mt-6 pt-6 border-t border-slate-100 space-y-3">
      <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
        <Globe size={12} className="text-zydus-teal" />
        Verified Sources & References
      </div>
      <div className="flex flex-wrap gap-2">
        {chunks.map((chunk: any, i: number) => {
          const source = chunk.web || chunk.maps;
          if (!source) return null;
          return (
            <a 
              key={i}
              href={source.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-slate-50 border border-slate-100 rounded-full text-[10px] font-medium text-slate-500 hover:bg-zydus-teal/5 hover:border-zydus-teal/20 hover:text-zydus-teal transition-all flex items-center gap-1.5"
            >
              <span className="w-1 h-1 rounded-full bg-zydus-teal/40" />
              {source.title || new URL(source.uri).hostname}
            </a>
          );
        })}
      </div>
    </div>
  );
};
