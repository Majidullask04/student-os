import React from 'react';

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={`${keyPrefix}-${index}`} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${index}`}>{part}</React.Fragment>;
    });
}

/**
 * Renders the plain Markdown returned by the server without injecting HTML.
 * Supports headings, bullet lists, numbered lists, bold runs and paragraphs.
 */
export const DocumentBody: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let key = 0;

  const flushList = () => {
    if (!list) return;
    const current = list;
    list = null;
    const listKey = `list-${key++}`;
    const items = current.items.map((item, index) => (
      <li key={`${listKey}-${index}`}>{renderInline(item, `${listKey}-${index}`)}</li>
    ));
    blocks.push(
      current.ordered ? (
        <ol key={listKey} className="list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-ink-soft">
          {items}
        </ol>
      ) : (
        <ul key={listKey} className="list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-ink-soft">
          {items}
        </ul>
      )
    );
  };

  content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        return;
      }
      if (line.startsWith('```')) {
        flushList();
        return;
      }

      const heading = /^(#{1,4})\s+(.*)$/.exec(line);
      if (heading) {
        flushList();
        const isMajor = heading[1].length <= 2;
        blocks.push(
          <p
            key={`heading-${key++}`}
            className={`${isMajor ? 'text-[14px]' : 'text-[13px]'} mt-1 font-semibold text-ink`}
          >
            {renderInline(heading[2], `heading-${key}`)}
          </p>
        );
        return;
      }

      const bullet = /^[-*•]\s+(.*)$/.exec(line);
      if (bullet) {
        if (!list || list.ordered) {
          flushList();
          list = { ordered: false, items: [] };
        }
        list.items.push(bullet[1]);
        return;
      }

      const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
      if (numbered) {
        if (!list || !list.ordered) {
          flushList();
          list = { ordered: true, items: [] };
        }
        list.items.push(numbered[1]);
        return;
      }

      flushList();
      blocks.push(
        <p key={`paragraph-${key++}`} className="text-[12px] leading-relaxed text-ink-soft">
          {renderInline(line, `paragraph-${key}`)}
        </p>
      );
    });

  flushList();

  return <div className={`space-y-2 ${className}`}>{blocks}</div>;
};
