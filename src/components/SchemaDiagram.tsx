import React from 'react';
import { motion } from 'motion/react';
import { Database, Hash, Type, Calendar, CheckCircle2, ChevronRight, X } from 'lucide-react';

interface Column {
  name: string;
  type: 'numeric' | 'categorical' | 'datetime' | 'boolean';
}

interface SchemaDiagramProps {
  tableName: string;
  columns: Column[];
  onClose?: () => void;
}

export const SchemaDiagram: React.FC<SchemaDiagramProps> = ({ tableName, columns, onClose }) => {
  const getTypeIcon = (type: Column['type']) => {
    switch (type) {
      case 'numeric': return <Hash size={14} className="text-blue-500" />;
      case 'datetime': return <Calendar size={14} className="text-emerald-500" />;
      case 'boolean': return <CheckCircle2 size={14} className="text-amber-500" />;
      default: return <Type size={14} className="text-slate-400" />;
    }
  };

  return (
    <div className="p-6 bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 max-w-md w-full relative">
      {onClose && (
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-all"
        >
          <X size={16} />
        </button>
      )}
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-50">
        <div className="p-2 bg-indigo-600 rounded-xl text-white">
          <Database size={20} />
        </div>
        <div>
          <h3 className="text-lg font-serif italic font-bold text-slate-900">{tableName}</h3>
          <p className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Table Schema</p>
        </div>
      </div>

      <div className="space-y-2 max-h-[350px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
        {columns.map((col, idx) => (
          <motion.div
            key={col.name}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.05 }}
            className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-white border border-slate-100 rounded-lg shadow-sm group-hover:border-indigo-200 transition-colors">
                {getTypeIcon(col.type)}
              </div>
              <span className="text-sm font-mono text-slate-700">{col.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold text-slate-300 tracking-tighter group-hover:text-indigo-400 transition-colors">
                {col.type}
              </span>
              <ChevronRight size={12} className="text-slate-200 group-hover:text-indigo-300 transition-colors" />
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 pt-4 border-t border-slate-50 flex items-center justify-between">
        <div className="text-[10px] text-slate-400 italic">
          Total columns: {columns.length}
        </div>
        <div className="flex gap-1">
          {[...new Set(columns.map(c => c.type))].map(type => (
            <div key={type} className="w-2 h-2 rounded-full bg-slate-200" title={type} />
          ))}
        </div>
      </div>
    </div>
  );
};
