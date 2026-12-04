import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Save,
  Search,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import {
  BULK_AVAILABILITY_OPTIONS,
  fetchBulkProducts,
  saveBulkProducts,
  type BulkAvailability,
  type BulkProduct,
  type BulkProductUpdate
} from '../../services/bulkProductService';

/**
 * Bulk price / availability / stock editor.
 *
 * Edits are local until "Save All": changed rows are highlighted, CSV
 * import only previews and then applies to the local rows, and nothing is
 * written to Supabase without an explicit save. An empty price means
 * Price on Request; an empty stock quantity means stock is untracked.
 * If the stock_quantity column does not exist yet (migration not run),
 * stock editing is disabled with a note and price/availability still save.
 */

type FilterKey = 'all' | 'por' | 'out' | 'low';

interface OriginalValues {
  price: number | null;
  availability: BulkAvailability;
  stock_quantity: number | null;
}

interface EditableRow {
  id: string;
  name: string;
  unit: string | null;
  priceInput: string;
  availability: BulkAvailability;
  stockInput: string;
  original: OriginalValues;
}

interface SaveSummary {
  tone: 'success' | 'error';
  heading: string;
  errors: string[];
}

interface ImportPreviewRow {
  line: number;
  csvLabel: string;
  status: 'matched' | 'unmatched' | 'error';
  message?: string;
  productId?: string;
  productName?: string;
  changes: string[];
  apply?: {
    priceInput: string;
    availability?: BulkAvailability;
    stockInput?: string;
  };
}

interface ImportPreview {
  fileName: string;
  rows: ImportPreviewRow[];
  matchedCount: number;
  unmatchedCount: number;
  errorCount: number;
  stockIgnored: boolean;
}

const LOW_STOCK_THRESHOLD = 5;

const formatPriceInput = (price: number | null): string =>
  price === null ? '' : String(price);

const formatStockInput = (stock: number | null): string =>
  stock === null ? '' : String(stock);

const toEditableRow = (product: BulkProduct): EditableRow => ({
  id: product.id,
  name: product.name,
  unit: product.unit,
  priceInput: formatPriceInput(product.price),
  availability: product.availability,
  stockInput: formatStockInput(product.stock_quantity),
  original: {
    price: product.price,
    availability: product.availability,
    stock_quantity: product.stock_quantity
  }
});

const parsePriceInput = (
  input: string
): { value: number | null; valid: boolean } => {
  const trimmed = input.trim();
  if (trimmed === '') return { value: null, valid: true };
  const value = Number(trimmed.replace(/[₹,\s]/g, ''));
  return Number.isFinite(value) && value > 0
    ? { value, valid: true }
    : { value: null, valid: false };
};

const parseStockInput = (
  input: string
): { value: number | null; valid: boolean } => {
  const trimmed = input.trim();
  if (trimmed === '') return { value: null, valid: true };
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 0
    ? { value, valid: true }
    : { value: null, valid: false };
};

const rowValidationError = (row: EditableRow, stockColumnMissing: boolean): string | null => {
  if (!parsePriceInput(row.priceInput).valid) {
    return 'price must be greater than 0, or empty for Price on Request';
  }
  if (!stockColumnMissing && !parseStockInput(row.stockInput).valid) {
    return 'stock quantity must be a whole number of 0 or more, or empty if untracked';
  }
  return null;
};

const isRowDirty = (row: EditableRow, stockColumnMissing: boolean): boolean => {
  const price = parsePriceInput(row.priceInput);
  if (!price.valid || price.value !== row.original.price) return true;
  if (row.availability !== row.original.availability) return true;
  if (!stockColumnMissing) {
    const stock = parseStockInput(row.stockInput);
    if (!stock.valid || stock.value !== row.original.stock_quantity) return true;
  }
  return false;
};

const displayPrice = (price: number | null): string =>
  price === null ? 'Price on Request' : `₹${price.toLocaleString('en-IN')}`;

const displayStock = (stock: number | null): string =>
  stock === null ? 'untracked' : String(stock);

// ---------------------------------------------------------------------------
// CSV helpers
// ---------------------------------------------------------------------------

const csvEscape = (value: string): string =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

const buildExportCsv = (rows: EditableRow[], stockColumnMissing: boolean): string => {
  const header = 'id,name,price,price_on_request,availability,stock_quantity,unit';
  const lines = rows.map((row) => {
    const price = parsePriceInput(row.priceInput);
    const stock = parseStockInput(row.stockInput);
    const cells = [
      row.id,
      row.name,
      price.valid ? (price.value === null ? '' : String(price.value)) : row.priceInput.trim(),
      price.valid ? String(price.value === null) : 'false',
      row.availability,
      stockColumnMissing
        ? ''
        : stock.valid
          ? stock.value === null
            ? ''
            : String(stock.value)
          : row.stockInput.trim(),
      row.unit ?? ''
    ];
    return cells.map(csvEscape).join(',');
  });
  return [header, ...lines].join('\r\n');
};

/** Minimal RFC-4180-style parser: quoted commas, "" escapes, CRLF, quoted newlines. */
const parseCsv = (text: string): string[][] => {
  const source = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      record.push(field);
      field = '';
      records.push(record);
      record = [];
    } else {
      field += char;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
};

const normalizeHeader = (header: string): string => {
  const key = header.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'product_id') return 'id';
  if (key === 'product_name') return 'name';
  if (key === 'stock' || key === 'qty' || key === 'quantity') return 'stock_quantity';
  return key;
};

const normalizeNameKey = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const isTruthyCell = (value: string): boolean =>
  ['true', 'yes', 'y', '1'].includes(value.trim().toLowerCase());

const parseCsvAvailability = (value: string): BulkAvailability | null => {
  const key = value.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  if (key === 'in stock' || key === 'available') return 'In Stock';
  if (key === 'available on order' || key === 'on order') return 'Available on Order';
  if (key === 'out of stock' || key === 'out') return 'Out of Stock';
  return null;
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export const AdminBulkEditor: React.FC = () => {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stockColumnMissing, setStockColumnMissing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [saving, setSaving] = useState(false);
  const [saveSummary, setSaveSummary] = useState<SaveSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    const result = await fetchBulkProducts();
    setRows(result.products.map(toEditableRow));
    setStockColumnMissing(result.stockColumnMissing);
    setLoadError(result.error ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirtyIds = useMemo(
    () =>
      new Set(
        rows.filter((row) => isRowDirty(row, stockColumnMissing)).map((row) => row.id)
      ),
    [rows, stockColumnMissing]
  );
  const dirtyCount = dirtyIds.size;

  // Filter membership uses the values as loaded, so a row being fixed
  // (e.g. typing a price into a Price-on-Request row) does not vanish
  // from the filtered list mid-edit.
  const counts = useMemo(
    () => ({
      all: rows.length,
      por: rows.filter((row) => row.original.price === null).length,
      out: rows.filter((row) => row.original.availability === 'Out of Stock').length,
      low: rows.filter(
        (row) =>
          row.original.stock_quantity !== null &&
          row.original.stock_quantity <= LOW_STOCK_THRESHOLD
      ).length
    }),
    [rows]
  );

  const visibleRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (query && !row.name.toLowerCase().includes(query)) return false;
      if (filter === 'por') return row.original.price === null;
      if (filter === 'out') return row.original.availability === 'Out of Stock';
      if (filter === 'low') {
        return (
          row.original.stock_quantity !== null &&
          row.original.stock_quantity <= LOW_STOCK_THRESHOLD
        );
      }
      return true;
    });
  }, [rows, searchQuery, filter]);

  const updateRow = (id: string, patch: Partial<EditableRow>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleReload = () => {
    if (
      dirtyCount > 0 &&
      !window.confirm(
        `You have ${dirtyCount} unsaved change(s). Reloading will discard them. Continue?`
      )
    ) {
      return;
    }
    setSaveSummary(null);
    setNotice(null);
    setImportPreview(null);
    setImportError(null);
    setLoading(true);
    void load();
  };

  const handleResetEdits = () => {
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        priceInput: formatPriceInput(row.original.price),
        availability: row.original.availability,
        stockInput: formatStockInput(row.original.stock_quantity)
      }))
    );
    setSaveSummary(null);
    setNotice(null);
  };

  const handleSaveAll = async () => {
    const dirtyRows = rows.filter((row) => dirtyIds.has(row.id));
    if (dirtyRows.length === 0 || saving) return;

    const invalid = dirtyRows
      .map((row) => ({ row, error: rowValidationError(row, stockColumnMissing) }))
      .filter((entry): entry is { row: EditableRow; error: string } => entry.error !== null);
    if (invalid.length > 0) {
      setSaveSummary({
        tone: 'error',
        heading: `Fix ${invalid.length} invalid row(s) before saving — nothing was saved.`,
        errors: invalid.map(({ row, error }) => `${row.name}: ${error}.`)
      });
      return;
    }

    const updates: BulkProductUpdate[] = dirtyRows.map((row) => {
      const price = parsePriceInput(row.priceInput).value;
      return {
        id: row.id,
        name: row.name,
        price,
        price_on_request: price === null,
        availability: row.availability,
        stock_quantity: stockColumnMissing
          ? row.original.stock_quantity
          : parseStockInput(row.stockInput).value
      };
    });

    setSaving(true);
    setSaveSummary(null);
    const result = await saveBulkProducts(updates, {
      includeStockQuantity: !stockColumnMissing
    });
    setSaving(false);

    if (result.stockColumnMissing && !stockColumnMissing) {
      setStockColumnMissing(true);
    }

    // Saved rows become the new baseline; failed rows stay dirty for retry.
    const savedIds = new Set(
      result.results.filter((entry) => entry.success).map((entry) => entry.id)
    );
    if (savedIds.size > 0) {
      setRows((prev) =>
        prev.map((row) =>
          savedIds.has(row.id)
            ? {
                ...row,
                original: {
                  price: parsePriceInput(row.priceInput).value,
                  availability: row.availability,
                  stock_quantity: stockColumnMissing
                    ? row.original.stock_quantity
                    : parseStockInput(row.stockInput).value
                }
              }
            : row
        )
      );
    }

    const errors = result.results
      .filter((entry) => !entry.success)
      .map((entry) => `${entry.name ?? entry.id}: ${entry.error ?? 'Update failed.'}`);
    const stockNote =
      result.stockColumnMissing && !stockColumnMissing
        ? ' Stock quantities were not saved because the stock_quantity column does not exist yet.'
        : '';
    setSaveSummary({
      tone: result.failureCount === 0 ? 'success' : 'error',
      heading:
        result.failureCount === 0
          ? `Saved ${result.successCount} product(s).${stockNote}`
          : `Saved ${result.successCount} of ${updates.length} product(s); ${result.failureCount} failed and remain unsaved.${stockNote}`,
      errors
    });
  };

  const handleExportCsv = () => {
    const csv = buildExportCsv(rows, stockColumnMissing);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `products-bulk-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const buildImportPreview = (fileName: string, text: string): ImportPreview | string => {
    const records = parseCsv(text)
      .map((cells, index) => ({ cells, line: index + 1 }))
      .filter(({ cells }) => cells.some((cell) => cell.trim() !== ''));
    if (records.length === 0) return 'The CSV file is empty.';

    const headers = records[0].cells.map(normalizeHeader);
    const columnIndex = (name: string): number => headers.indexOf(name);
    const idIdx = columnIndex('id');
    const nameIdx = columnIndex('name');
    const priceIdx = columnIndex('price');
    const porIdx = columnIndex('price_on_request');
    const availabilityIdx = columnIndex('availability');
    const stockIdx = columnIndex('stock_quantity');

    if ((idIdx === -1 && nameIdx === -1) || priceIdx === -1) {
      return `CSV header row must include name or id, plus price. Found: ${records[0].cells.join(', ') || '(none)'}.`;
    }

    const cell = (cells: string[], index: number): string =>
      index === -1 ? '' : (cells[index] ?? '').trim();

    const byId = new Map(rows.map((row) => [row.id, row]));
    const byName = new Map<string, EditableRow[]>();
    rows.forEach((row) => {
      const key = normalizeNameKey(row.name);
      byName.set(key, [...(byName.get(key) ?? []), row]);
    });

    const previewRows: ImportPreviewRow[] = [];
    const seenProductIds = new Set<string>();
    let stockIgnored = false;

    records.slice(1).forEach(({ cells, line }) => {
      const csvId = cell(cells, idIdx);
      const csvName = cell(cells, nameIdx);
      const csvLabel = csvName || csvId || `Row ${line}`;
      const fail = (status: 'unmatched' | 'error', message: string) => {
        previewRows.push({ line, csvLabel, status, message, changes: [] });
      };

      if (!csvId && !csvName) {
        fail('error', 'Missing id and name.');
        return;
      }

      let product = csvId ? byId.get(csvId) : undefined;
      if (!product && csvName) {
        const candidates = byName.get(normalizeNameKey(csvName)) ?? [];
        if (candidates.length > 1) {
          fail('error', `Name matches ${candidates.length} products; use the id column instead.`);
          return;
        }
        product = candidates[0];
      }
      if (!product) {
        fail('unmatched', 'No product matches this id/name.');
        return;
      }
      if (seenProductIds.has(product.id)) {
        fail('error', `Duplicate row for "${product.name}"; only the first row is applied.`);
        return;
      }

      // Price: empty (or price_on_request true) means Price on Request.
      let price: number | null = null;
      const priceCell = cell(cells, priceIdx);
      if (porIdx !== -1 && isTruthyCell(cell(cells, porIdx))) {
        price = null;
      } else if (priceCell !== '') {
        const parsed = Number(priceCell.replace(/[₹,\s]/g, ''));
        if (!Number.isFinite(parsed) || parsed <= 0) {
          fail('error', `Invalid price "${priceCell}".`);
          return;
        }
        price = parsed;
      }

      let availability: BulkAvailability | undefined;
      const availabilityCell = cell(cells, availabilityIdx);
      if (availabilityIdx !== -1 && availabilityCell !== '') {
        const parsed = parseCsvAvailability(availabilityCell);
        if (!parsed) {
          fail(
            'error',
            `Invalid availability "${availabilityCell}" (use In Stock, Available on Order, or Out of Stock).`
          );
          return;
        }
        availability = parsed;
      }

      let stockInput: string | undefined;
      let stockValue: number | null | undefined;
      if (stockIdx !== -1) {
        const stockCell = cell(cells, stockIdx);
        if (stockColumnMissing) {
          if (stockCell !== '') stockIgnored = true;
        } else if (stockCell === '') {
          stockValue = null;
          stockInput = '';
        } else {
          const parsed = Number(stockCell);
          if (!Number.isInteger(parsed) || parsed < 0) {
            fail('error', `Invalid stock_quantity "${stockCell}".`);
            return;
          }
          stockValue = parsed;
          stockInput = String(parsed);
        }
      }

      const changes: string[] = [];
      const currentPrice = parsePriceInput(product.priceInput);
      const currentPriceValue = currentPrice.valid ? currentPrice.value : null;
      if (!currentPrice.valid || currentPriceValue !== price) {
        changes.push(
          `Price: ${currentPrice.valid ? displayPrice(currentPriceValue) : product.priceInput} → ${displayPrice(price)}`
        );
      }
      if (availability !== undefined && availability !== product.availability) {
        changes.push(`Availability: ${product.availability} → ${availability}`);
      }
      if (stockValue !== undefined) {
        const currentStock = parseStockInput(product.stockInput);
        if (!currentStock.valid || currentStock.value !== stockValue) {
          changes.push(
            `Stock: ${currentStock.valid ? displayStock(currentStock.value) : product.stockInput} → ${displayStock(stockValue)}`
          );
        }
      }
      if (stockColumnMissing && stockIdx !== -1 && cell(cells, stockIdx) !== '') {
        changes.push('Stock ignored (stock_quantity column missing)');
      }

      seenProductIds.add(product.id);
      previewRows.push({
        line,
        csvLabel,
        status: 'matched',
        productId: product.id,
        productName: product.name,
        changes: changes.length > 0 ? changes : ['No change'],
        apply: {
          priceInput: formatPriceInput(price),
          availability,
          stockInput
        }
      });
    });

    return {
      fileName,
      rows: previewRows,
      matchedCount: previewRows.filter((row) => row.status === 'matched').length,
      unmatchedCount: previewRows.filter((row) => row.status === 'unmatched').length,
      errorCount: previewRows.filter((row) => row.status === 'error').length,
      stockIgnored
    };
  };

  const handleImportFile = async (file: File) => {
    setImportError(null);
    setImportPreview(null);
    try {
      const text = await file.text();
      const preview = buildImportPreview(file.name, text);
      if (typeof preview === 'string') {
        setImportError(preview);
      } else if (preview.rows.length === 0) {
        setImportError('The CSV has a header row but no product rows.');
      } else {
        setImportPreview(preview);
      }
    } catch {
      setImportError('Could not read that file. Please choose a CSV file and try again.');
    }
  };

  const applyImport = () => {
    if (!importPreview) return;
    const applied = new Map(
      importPreview.rows
        .filter((row) => row.status === 'matched' && row.productId && row.apply)
        .map((row) => [row.productId as string, row.apply as NonNullable<ImportPreviewRow['apply']>])
    );
    setRows((prev) =>
      prev.map((row) => {
        const patch = applied.get(row.id);
        if (!patch) return row;
        return {
          ...row,
          priceInput: patch.priceInput,
          availability: patch.availability ?? row.availability,
          stockInput: patch.stockInput ?? row.stockInput
        };
      })
    );
    setNotice(
      `Applied ${applied.size} imported row(s) locally. Review the highlighted changes, then click Save All — nothing has been saved yet.`
    );
    setImportPreview(null);
  };

  const filterButtons: { key: FilterKey; label: string; count: number; disabled?: boolean }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'por', label: 'Price on Request only', count: counts.por },
    { key: 'out', label: 'Out of stock', count: counts.out },
    {
      key: 'low',
      label: `Low stock (≤${LOW_STOCK_THRESHOLD})`,
      count: counts.low,
      disabled: stockColumnMissing
    }
  ];

  const availabilitySelectClass = (availability: BulkAvailability): string =>
    availability === 'In Stock'
      ? 'bg-[#277A45]/20 text-[#4ade80] border-[#277A45]/40'
      : availability === 'Available on Order'
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
        : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#C99A3E]/15 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#C99A3E]">
              Inventory Management
            </span>
            <span className="text-white/30">•</span>
            <span className="text-xs text-white/50">{rows.length} products</span>
            {dirtyCount > 0 && (
              <>
                <span className="text-white/30">•</span>
                <span className="text-xs font-semibold text-[#C99A3E]">
                  {dirtyCount} unsaved change(s)
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Bulk Price &amp; Stock Editor
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Empty price = Price on Request. Empty stock = untracked. Changes are only
            written when you click Save All.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleReload}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0A2540] border border-[#C99A3E]/30 text-white/80 hover:text-white hover:border-[#C99A3E] text-xs sm:text-sm font-semibold transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#C99A3E]' : ''}`} />
            <span>Reload</span>
          </button>
          <button
            onClick={handleExportCsv}
            disabled={loading || rows.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0A2540] border border-[#C99A3E]/30 text-white/80 hover:text-white hover:border-[#C99A3E] text-xs sm:text-sm font-semibold transition-all disabled:opacity-50"
            title="Download all products as CSV (including unsaved edits)"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || saving || rows.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0A2540] border border-[#C99A3E]/30 text-white/80 hover:text-white hover:border-[#C99A3E] text-xs sm:text-sm font-semibold transition-all disabled:opacity-50"
            title="Import prices from CSV (preview first, never auto-saves)"
          >
            <Upload className="w-4 h-4" />
            <span>Import CSV</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label="Import CSV file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void handleImportFile(file);
            }}
          />
          <button
            onClick={() => void handleSaveAll()}
            disabled={loading || saving || dirtyCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36] shadow-lg shadow-[#C99A3E]/20 hover:brightness-105 transition-all disabled:opacity-50 disabled:shadow-none"
          >
            {saving ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? 'Saving…' : `Save All${dirtyCount > 0 ? ` (${dirtyCount})` : ''}`}</span>
          </button>
        </div>
      </div>

      {/* Stock column missing note */}
      {stockColumnMissing && !loading && (
        <div className="p-4 rounded-2xl border bg-amber-500/10 border-amber-500/40 text-amber-200 text-xs sm:text-sm flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            The <strong>stock_quantity</strong> column does not exist yet, so stock
            quantity editing is disabled. Run the stock migration in Supabase, then
            reload this page. Price and availability editing works normally.
          </span>
        </div>
      )}

      {/* Load error */}
      {loadError && (
        <div className="p-4 rounded-2xl border bg-rose-500/15 border-rose-500/40 text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-3">
          <span>Could not load products: {loadError}</span>
          <button
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Notice (e.g. import applied locally) */}
      {notice && (
        <div className="p-4 rounded-2xl border bg-[#277A45]/20 border-[#277A45]/40 text-[#4ade80] text-xs sm:text-sm flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            className="p-1 hover:bg-white/10 rounded-lg transition-colors shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Save result summary + errors */}
      {saveSummary && (
        <div
          className={`p-4 rounded-2xl border text-xs sm:text-sm space-y-2 ${
            saveSummary.tone === 'success'
              ? 'bg-[#277A45]/20 border-[#277A45]/40 text-[#4ade80]'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-semibold">
              {saveSummary.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              {saveSummary.heading}
            </span>
            <button
              onClick={() => setSaveSummary(null)}
              className="p-1 hover:bg-white/10 rounded-lg transition-colors shrink-0"
              aria-label="Dismiss save summary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {saveSummary.errors.length > 0 && (
            <ul className="list-disc pl-5 space-y-1 text-rose-100/90">
              {saveSummary.errors.map((error, index) => (
                <li key={`${index}-${error}`}>{error}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Search + filters */}
      <div className="bg-[#071A36] border border-[#C99A3E]/20 rounded-2xl p-4 sm:p-5 shadow-lg shadow-black/20 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by product name..."
            className="w-full pl-10 pr-10 py-2.5 bg-[#0A2540] border border-[#C99A3E]/25 rounded-xl text-white text-xs sm:text-sm placeholder-white/40 focus:outline-none focus:border-[#C99A3E] transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/40 hover:text-white rounded-lg"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filterButtons.map((button) => (
            <button
              key={button.key}
              onClick={() => setFilter(button.key)}
              disabled={button.disabled}
              title={
                button.disabled
                  ? 'Low-stock filter needs the stock_quantity column'
                  : undefined
              }
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                filter === button.key
                  ? 'bg-[#C99A3E] text-[#071A36] border-[#C99A3E]'
                  : 'bg-[#0A2540] text-white/70 border-[#C99A3E]/25 hover:text-white hover:border-[#C99A3E]/60'
              }`}
            >
              {button.label} ({button.count})
            </button>
          ))}
          <span className="text-xs text-white/50 ml-auto">
            Showing <strong className="text-[#C99A3E]">{visibleRows.length}</strong> of{' '}
            <strong>{rows.length}</strong> products
          </span>
        </div>

        <p className="text-[11px] text-white/40 leading-relaxed">
          Filters use the values as loaded, so edited rows stay visible until you save
          or reload. CSV import needs a header row with <strong>name</strong> or{' '}
          <strong>id</strong>, plus <strong>price</strong> (optional:{' '}
          <strong>availability</strong>, <strong>stock_quantity</strong>). Import shows
          a preview first and never auto-saves.
        </p>
      </div>

      {/* Import error */}
      {importError && (
        <div className="p-4 rounded-2xl border bg-rose-500/15 border-rose-500/40 text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-3">
          <span>CSV import: {importError}</span>
          <button
            onClick={() => setImportError(null)}
            className="p-1 hover:bg-white/10 rounded-lg transition-colors shrink-0"
            aria-label="Dismiss import error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Import preview */}
      {importPreview && (
        <div className="bg-[#071A36] border border-[#C99A3E]/40 rounded-3xl p-4 sm:p-6 shadow-xl shadow-black/30 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Import preview — {importPreview.fileName}
              </h2>
              <p className="text-xs text-white/60 mt-1">
                <strong className="text-[#4ade80]">{importPreview.matchedCount} matched</strong>
                {' • '}
                <strong className="text-amber-300">{importPreview.unmatchedCount} unmatched</strong>
                {' • '}
                <strong className="text-rose-300">{importPreview.errorCount} error(s)</strong>
                {importPreview.stockIgnored &&
                  ' • stock values ignored (stock_quantity column missing)'}
              </p>
              <p className="text-[11px] text-white/40 mt-1">
                Applying only updates this page. Nothing is saved until you click Save All.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => setImportPreview(null)}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={applyImport}
                disabled={importPreview.matchedCount === 0}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36] text-xs font-bold shadow-lg shadow-[#C99A3E]/20 hover:brightness-105 transition-all disabled:opacity-50 disabled:shadow-none"
              >
                Apply {importPreview.matchedCount} matched row(s)
              </button>
            </div>
          </div>

          <div className="overflow-auto max-h-96 rounded-2xl border border-[#C99A3E]/15">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="sticky top-0 bg-[#0A2540]">
                <tr className="text-white/50 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Row</th>
                  <th className="py-2.5 px-3">CSV product</th>
                  <th className="py-2.5 px-3">Matched product</th>
                  <th className="py-2.5 px-3">Changes / problem</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C99A3E]/10">
                {importPreview.rows.map((previewRow) => (
                  <tr key={previewRow.line} className="hover:bg-[#0A2540]/60">
                    <td className="py-2.5 px-3 text-white/50">{previewRow.line}</td>
                    <td className="py-2.5 px-3 text-white/80 max-w-[180px] truncate" title={previewRow.csvLabel}>
                      {previewRow.csvLabel}
                    </td>
                    <td className="py-2.5 px-3 text-white/80 max-w-[180px] truncate" title={previewRow.productName}>
                      {previewRow.productName ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 text-white/70">
                      {previewRow.status === 'matched'
                        ? previewRow.changes.join('; ')
                        : previewRow.message}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          previewRow.status === 'matched'
                            ? 'bg-[#277A45]/20 text-[#4ade80] border-[#277A45]/40'
                            : previewRow.status === 'unmatched'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        }`}
                      >
                        {previewRow.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Products table */}
      <div className="bg-[#071A36] border border-[#C99A3E]/20 rounded-3xl shadow-xl shadow-black/30 overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-white/40 text-sm flex flex-col items-center justify-center">
            <RefreshCw className="w-6 h-6 text-[#C99A3E] animate-spin mb-3" />
            <span>Loading products for bulk editing...</span>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="py-20 text-center space-y-2 px-4">
            <h3 className="text-base font-bold text-white">No products to show</h3>
            <p className="text-xs text-white/50 max-w-sm mx-auto">
              {rows.length === 0
                ? 'No products were loaded. Check the connection and reload.'
                : 'No products match the current search and filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#C99A3E]/15 text-white/50 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3 w-40">Price (₹)</th>
                  <th className="py-3 px-3 w-48">Availability</th>
                  <th className="py-3 px-3 w-36">Stock qty</th>
                  <th className="py-3 px-4 w-28">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C99A3E]/10">
                {visibleRows.map((row) => {
                  const dirty = dirtyIds.has(row.id);
                  const validationError = rowValidationError(row, stockColumnMissing);
                  const price = parsePriceInput(row.priceInput);
                  const stock = parseStockInput(row.stockInput);
                  const isLowStock =
                    !stockColumnMissing &&
                    stock.valid &&
                    stock.value !== null &&
                    stock.value <= LOW_STOCK_THRESHOLD;
                  const inputBorder = (invalid: boolean): string =>
                    invalid
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : dirty
                        ? 'border-[#C99A3E]/70 focus:border-[#C99A3E]'
                        : 'border-[#C99A3E]/25 focus:border-[#C99A3E]';

                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors ${
                        dirty ? 'bg-[#C99A3E]/10' : 'hover:bg-[#0A2540]/60'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              dirty ? 'bg-[#C99A3E]' : 'bg-white/15'
                            }`}
                            title={dirty ? 'Unsaved changes' : undefined}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-white leading-snug">{row.name}</p>
                            <p className="text-[11px] text-white/40 mt-0.5">
                              {row.unit ? `Unit: ${row.unit} • ` : ''}
                              <span className="font-mono" title={row.id}>
                                {row.id.length > 18 ? `${row.id.slice(0, 18)}…` : row.id}
                              </span>
                            </p>
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {price.valid && price.value === null && (
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                                  Price on Request
                                </span>
                              )}
                              {isLowStock && (
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold">
                                  Low stock
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="relative w-32">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40 text-xs">
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.priceInput}
                            disabled={saving}
                            onChange={(event) =>
                              updateRow(row.id, { priceInput: event.target.value })
                            }
                            placeholder="On request"
                            aria-label={`Price for ${row.name} (empty means Price on Request)`}
                            className={`w-full pl-6 pr-2.5 py-1.5 bg-[#0A2540] border rounded-lg text-white text-sm placeholder-white/30 focus:outline-none transition-all disabled:opacity-50 ${inputBorder(!price.valid)}`}
                          />
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <select
                          value={row.availability}
                          disabled={saving}
                          onChange={(event) =>
                            updateRow(row.id, {
                              availability: event.target.value as BulkAvailability
                            })
                          }
                          aria-label={`Availability for ${row.name}`}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50 ${availabilitySelectClass(row.availability)}`}
                        >
                          {BULK_AVAILABILITY_OPTIONS.map((option) => (
                            <option key={option} value={option} className="bg-[#071A36] text-white">
                              {option}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={stockColumnMissing ? '' : row.stockInput}
                          disabled={saving || stockColumnMissing}
                          onChange={(event) =>
                            updateRow(row.id, { stockInput: event.target.value })
                          }
                          placeholder={stockColumnMissing ? 'Unavailable' : 'Untracked'}
                          title={
                            stockColumnMissing
                              ? 'Stock editing needs the stock_quantity column (run the migration, then reload)'
                              : 'Empty means stock is not tracked'
                          }
                          aria-label={`Stock quantity for ${row.name} (empty means untracked)`}
                          className={`w-24 px-2.5 py-1.5 bg-[#0A2540] border rounded-lg text-white text-sm placeholder-white/30 focus:outline-none transition-all disabled:opacity-50 ${inputBorder(!stock.valid)}`}
                        />
                      </td>

                      <td className="py-3 px-4 align-top">
                        {validationError ? (
                          <span className="text-[11px] font-semibold text-rose-300">
                            Invalid: {validationError}
                          </span>
                        ) : dirty ? (
                          <span className="text-[11px] font-semibold text-[#C99A3E]">
                            ● Unsaved
                          </span>
                        ) : (
                          <span className="text-[11px] text-white/30">Saved</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sticky save bar while there are unsaved changes */}
      {dirtyCount > 0 && !loading && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#0A2540] border border-[#C99A3E]/50 shadow-2xl shadow-black/60">
          <span className="text-xs sm:text-sm text-white/80">
            <strong className="text-[#C99A3E]">{dirtyCount}</strong> product(s) with
            unsaved changes
          </span>
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleResetEdits}
              disabled={saving}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              Discard edits
            </button>
            <button
              onClick={() => void handleSaveAll()}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36] text-xs sm:text-sm font-bold shadow-lg shadow-[#C99A3E]/20 hover:brightness-105 transition-all disabled:opacity-50"
            >
              {saving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{saving ? 'Saving…' : `Save All (${dirtyCount})`}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminBulkEditor;
