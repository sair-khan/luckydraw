export default function Pager({ page, pages, total, onPage }) {
  if (!pages || pages <= 1) {
    return total != null ? <p className="px-1 text-xs text-slate-500">{total} result{total === 1 ? '' : 's'}</p> : null;
  }
  return (
    <div className="flex items-center justify-between gap-3 px-1 pt-3 text-sm">
      <span className="text-xs text-slate-500">
        Page {page} of {pages}
        {total != null ? ` · ${total} results` : ''}
      </span>
      <div className="flex gap-2">
        <button className="btn-ghost px-3 py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          ← Prev
        </button>
        <button className="btn-ghost px-3 py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next →
        </button>
      </div>
    </div>
  );
}
