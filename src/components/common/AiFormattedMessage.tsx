import React from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { AiGroundedSource } from '../../services/aiAssistantClient';

interface AiFormattedMessageProps {
  text: string;
  sources?: AiGroundedSource[];
  compact?: boolean;
}

function renderInlineSpans(line: string): React.ReactNode[] {
  // Split inline **bold** and `code` segments safely without dangerouslySetInnerHTML
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-[#070B16] border border-cyan-500/30 font-mono text-[0.9em] text-cyan-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const AiFormattedMessage: React.FC<AiFormattedMessageProps> = ({
  text,
  sources,
  compact = false,
}) => {
  const lines = (text || '').split('\n');

  return (
    <div className={compact ? 'space-y-1.5 text-[11px] leading-relaxed' : 'space-y-2 text-xs leading-relaxed'}>
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        // Heading (### or ##)
        if (/^#{1,3}\s+/.test(trimmed)) {
          const cleanHeading = trimmed.replace(/^#{1,3}\s+/, '');
          return (
            <p
              key={idx}
              className="font-extrabold text-[#00F0FF] tracking-wide pt-1 first:pt-0"
            >
              {renderInlineSpans(cleanHeading)}
            </p>
          );
        }

        // Numbered list item
        const numberedMatch = trimmed.match(/^(\d+[.)])\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="font-mono font-bold text-[#00F0FF] shrink-0">{numberedMatch[1]}</span>
              <span className="text-slate-200">{renderInlineSpans(numberedMatch[2])}</span>
            </div>
          );
        }

        // Bullet item
        const bulletMatch = trimmed.match(/^([•*-])\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="text-cyan-400 font-black shrink-0">•</span>
              <span className="text-slate-200">{renderInlineSpans(bulletMatch[2])}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="text-slate-200">
            {renderInlineSpans(trimmed)}
          </p>
        );
      })}

      {sources && sources.length > 0 && (
        <div className="pt-2 mt-2 border-t border-slate-700/60 space-y-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
            <Globe className="w-3 h-3" />
            <span>Web Research Sources</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {sources.map((src, idx) => (
              <a
                key={`${src.uri}-${idx}`}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#070B16] hover:bg-cyan-950/60 border border-cyan-500/30 text-[10px] text-cyan-300 hover:text-white transition-colors max-w-full"
              >
                <span className="truncate max-w-[160px]">{src.title}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
