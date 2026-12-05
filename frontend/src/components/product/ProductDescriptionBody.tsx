import { Fragment } from 'react';
import { CheckIcon, ExclamationTriangleIcon, InformationCircleIcon } from '@heroicons/react/24/outline';
import { emphasisRuns, parseDescriptionBlocks, type DescriptionBlock } from '@/lib/product-description-blocks';
import { splitBoxItem } from '@/lib/product-facts';

function Rich({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {emphasisRuns(line).map((run, ri) =>
            run.strong ? (
              <strong key={ri} className="font-bold text-[var(--site-ink)]">{run.text}</strong>
            ) : (
              <Fragment key={ri}>{run.text}</Fragment>
            )
          )}
          {li < lines.length - 1 ? <br /> : null}
        </Fragment>
      ))}
    </>
  );
}

// Box rows: one column on phones, two columns from `sm`. Borders are drawn per row so nothing
// sticks out past the rounded frame, and a lone last item spans the full width.
const BOX_ROW =
  'flex items-center gap-3 px-4 py-2.5 border-t border-dashed border-[var(--site-line)] first:border-t-0 sm:[&:nth-child(2)]:border-t-0 sm:odd:border-r sm:last:odd:col-span-2 sm:last:odd:border-r-0';
// When the box sits in the narrow right column (lg+), go back to a single column.
const BOX_ROW_ASIDE = ' lg:[&:nth-child(2)]:border-t lg:odd:border-r-0 lg:last:odd:col-span-1';

function Block({ block, index, inAside }: { block: DescriptionBlock; index: number; inAside: boolean }) {
  switch (block.kind) {
    case 'lead':
      return (
        <p className="pdp-desc-lead text-[16px] font-medium leading-7 text-slate-800 sm:text-[17px] sm:leading-8">
          <Rich text={block.text} />
        </p>
      );
    case 'para':
      return (
        <p className="text-[15px] leading-7 text-slate-700 sm:text-base">
          <Rich text={block.text} />
        </p>
      );
    case 'heading':
      return (
        <h3 className="pdp-desc-heading flex items-center gap-2.5 pt-2 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-ink)] sm:text-sm">
          <span aria-hidden className="h-4 w-1.5 shrink-0 rounded-full bg-[var(--site-primary)]" />
          {block.text}
        </h3>
      );
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag className="pdp-desc-list space-y-2.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-7 text-slate-700 sm:text-base">
              {block.ordered ? (
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--site-ink)] text-xs font-extrabold text-white">
                  {i + 1}
                </span>
              ) : (
                <span aria-hidden className="mt-[0.7rem] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--site-primary)]" />
              )}
              <span className="min-w-0">
                {item.label ? <strong className="font-bold text-[var(--site-ink)]">{item.label}: </strong> : null}
                <Rich text={item.text} />
              </span>
            </li>
          ))}
        </ListTag>
      );
    }
    case 'callout': {
      const safety = block.tone === 'safety';
      const Icon = safety ? ExclamationTriangleIcon : InformationCircleIcon;
      return (
        <aside
          role="note"
          className={`pdp-desc-callout flex gap-3 rounded-xl border-2 p-3.5 sm:p-4 ${
            safety ? 'border-amber-300 bg-amber-50' : 'border-[var(--site-line)] bg-[var(--site-cream)]'
          }`}
        >
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${safety ? 'text-amber-600' : 'text-[var(--site-primary)]'}`} />
          <div className="min-w-0">
            <p className={`text-[11px] font-extrabold uppercase tracking-[0.08em] ${safety ? 'text-amber-800' : 'text-[var(--site-ink)]'}`}>
              {block.label}
            </p>
            <p className={`mt-0.5 text-sm leading-6 ${safety ? 'text-amber-950' : 'text-slate-700'}`}>
              <Rich text={block.text} />
            </p>
          </div>
        </aside>
      );
    }
    case 'box':
      return (
        <div
          id={index >= 0 ? 'whats-in-the-box' : undefined}
          className="pdp-desc-box scroll-mt-40 overflow-hidden rounded-xl border-2 border-[var(--site-ink)] bg-white"
        >
          <h3 className="flex items-center justify-between gap-2 border-b-2 border-[var(--site-ink)] bg-[var(--site-yellow)] px-4 py-2.5 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-ink)] sm:text-sm">
            <span>{block.title}</span>
            <span className="shrink-0 rounded-full bg-[var(--site-ink)] px-2 py-0.5 text-[11px] font-bold normal-case tracking-normal text-white">
              {block.items.length} {block.items.length === 1 ? 'item' : 'items'}
            </span>
          </h3>
          <ul className={inAside ? 'grid sm:grid-cols-2 lg:grid-cols-1' : 'grid sm:grid-cols-2'}>
            {block.items.map((raw, i) => {
              const { name, qty } = splitBoxItem(raw);
              return (
                <li key={`${raw}-${i}`} className={inAside ? BOX_ROW + BOX_ROW_ASIDE : BOX_ROW}>
                  <CheckIcon className="h-4 w-4 shrink-0 text-[var(--site-primary)]" strokeWidth={3} />
                  <span className="min-w-0 flex-1 text-sm font-semibold text-slate-800">{name}</span>
                  {qty ? (
                    <span className="shrink-0 rounded-md bg-[var(--site-cream)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--site-ink)]">
                      ×{qty}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      );
    default:
      return null;
  }
}

/** Packing lists and notes go in the right-hand column on wide screens. */
function isAsideBlock(block: DescriptionBlock) {
  return block.kind === 'box' || block.kind === 'callout';
}

/** Structured, readable rendering of a stored product description. Pure: safe for server rendering. */
export default function ProductDescriptionBody({ description }: { description: string }) {
  const blocks = parseDescriptionBlocks(description);
  if (!blocks.length) return null;

  let boxSeen = false;
  const items = blocks.map((block, i) => {
    // Only the first packing list gets the #whats-in-the-box anchor.
    const anchor = block.kind === 'box' && !boxSeen ? i : -1;
    if (block.kind === 'box') boxSeen = true;
    return { block, i, anchor };
  });
  const main = items.filter((x) => !isAsideBlock(x.block));
  const side = items.filter((x) => isAsideBlock(x.block));

  // Only text, or only box/notes: one full-width column.
  if (!main.length || !side.length) {
    return (
      <div className="product-description space-y-4 break-words">
        {items.map((x) => (
          <Block key={x.i} block={x.block} index={x.anchor} inAside={false} />
        ))}
      </div>
    );
  }

  // Phones/tablets: text first, then box and notes. Desktop: text on the left, box and notes on the right.
  return (
    <div className="product-description break-words lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-10">
      <div className="min-w-0 space-y-4">
        {main.map((x) => (
          <Block key={x.i} block={x.block} index={x.anchor} inAside={false} />
        ))}
      </div>
      <div className="mt-5 min-w-0 space-y-4 lg:mt-0">
        {side.map((x) => (
          <Block key={x.i} block={x.block} index={x.anchor} inAside />
        ))}
      </div>
    </div>
  );
}
