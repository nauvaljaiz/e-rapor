import React from 'react';

function renderInlineFormattedText(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
      return (
        <span key={idx} className="text-slate-500 text-[0.93em]">
          {part.slice(1, -1)}
        </span>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[0.88em] bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded-md border border-slate-200/80"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const AssistantMessageMarkdown: React.FC<{
  content: string;
  largeText: boolean;
}> = ({ content, largeText }) => {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    const numberedStartMatch = trimmed.match(/^(?:\*\*)?(\d+)\.(?:\*\*)?\s+(.*)$/);
    if (numberedStartMatch) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length) {
        const lineTrim = lines[i].trim();
        const match = lineTrim.match(/^(?:\*\*)?(\d+)\.(?:\*\*)?\s+(.*)$/);
        if (!match) break;
        items.push({ num: match[1], text: match[2] });
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-2 my-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span
                className={`inline-flex items-center justify-center rounded-full bg-sky-50 text-sky-900 border border-sky-200/90 font-semibold shrink-0 tabular-nums ${
                  largeText ? 'w-7 h-7 text-sm mt-0.5' : 'w-6 h-6 text-xs mt-[1px]'
                }`}
              >
                {item.num}
              </span>
              <span className="flex-1 min-w-0 leading-[1.6]">
                {renderInlineFormattedText(item.text)}
              </span>
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const lineTrim = lines[i].trim();
        const match = lineTrim.match(/^[-*•]\s+(.*)$/);
        if (!match) break;
        items.push(match[1]);
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-1.5 my-1.5 pl-0.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-sky-700/75 shrink-0 mt-[9px]"
              />
              <span className="flex-1 min-w-0">{renderInlineFormattedText(item)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${i}`} className="font-semibold text-slate-950 mt-2.5 mb-0.5">
          {renderInlineFormattedText(headingMatch[1])}
        </p>,
      );
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1">
        {renderInlineFormattedText(trimmed)}
      </p>,
    );
    i++;
  }

  return (
    <div
      className={`space-y-1.5 text-slate-700 break-words ${
        largeText
          ? 'text-[16px] sm:text-[16.5px] leading-[1.65]'
          : 'text-[14px] leading-[1.6]'
      }`}
    >
      {blocks}
    </div>
  );
};
