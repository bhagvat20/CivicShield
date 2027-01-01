import React, { useCallback, useEffect, useState } from 'react';
import { Database, RefreshCw, Table2, AlertCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';

interface CollectionStat {
  name: string;
  count: number;
}

interface DbInfo {
  databaseName: string;
  engine: string;
  host: string;
  totalCollections: number;
  totalDocuments: number;
  collections: CollectionStat[];
}

interface CollectionData {
  collection: string;
  columns: string[];
  rows: Record<string, unknown>[];
  total: number;
}

export function AdminDatabasePage() {
  const [info, setInfo] = useState<DbInfo | null>(null);
  const [selected, setSelected] = useState('complaints');
  const [data, setData] = useState<CollectionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [error, setError] = useState('');

  const loadInfo = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<{ data: DbInfo }>('/admin/database/info');
      const d = res.data.data;
      setInfo(d);
      if (d.collections.length > 0 && !d.collections.some((c) => c.name === selected)) {
        setSelected(d.collections[0].name);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load database metadata'));
    } finally {
      setLoading(false);
    }
  }, [selected]);

  const loadCollection = useCallback(async (col: string) => {
    setTableLoading(true);
    setError('');
    try {
      const res = await api.get<{ data: CollectionData }>(`/admin/database/collections/${col}?limit=30`);
      setData(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to load collection ${col}`));
    } finally {
      setTableLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  useEffect(() => {
    if (info && selected) loadCollection(selected);
  }, [info, selected, loadCollection]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2.5">
            <Database className="w-6 h-6 text-teal-600" /> Database Explorer
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Read-only MongoDB collection inspector for CivicShield (passwords hidden automatically).
          </p>
        </div>
        <button onClick={loadInfo} className="btn-secondary">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {info && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Database</div>
            <div className="text-lg font-bold text-navy-900 mt-1">{info.databaseName}</div>
          </div>
          <div className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Engine</div>
            <div className="text-sm font-bold text-teal-700 mt-1.5">{info.engine}</div>
          </div>
          <div className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Collections</div>
            <div className="text-lg font-bold text-navy-900 mt-1">{info.totalCollections}</div>
          </div>
          <div className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Documents</div>
            <div className="text-lg font-bold text-navy-900 mt-1">{info.totalDocuments}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3 card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-navy-900 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2">
            <Table2 className="w-4 h-4 text-teal-300" /> Collections
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {(info?.collections || []).map((c) => (
              <button
                key={c.name}
                onClick={() => setSelected(c.name)}
                className={`w-full px-4 py-2.5 flex items-center justify-between text-left text-xs transition ${
                  selected === c.name
                    ? 'bg-teal-50 text-teal-800 font-bold border-l-4 border-teal-600'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate font-mono">{c.name}</span>
                <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                  {c.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-9 card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="text-xs font-bold text-navy-900 font-mono">
              {selected} {data ? `(${data.rows.length} of ${data.total} docs)` : ''}
            </div>
            {tableLoading && <span className="text-xs text-teal-600 font-medium">Loading...</span>}
          </div>
          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-600">
                <tr>
                  {(data?.columns || []).map((col) => (
                    <th key={col} className="whitespace-nowrap px-3.5 py-2.5 font-semibold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data || data.rows.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, data?.columns.length || 1)} className="px-4 py-10 text-center text-slate-400">
                      {tableLoading ? 'Fetching documents...' : 'No documents found.'}
                    </td>
                  </tr>
                ) : (
                  data.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-teal-50/40">
                      {data.columns.map((col) => (
                        <td key={col} className="max-w-[220px] truncate whitespace-nowrap px-3.5 py-2 font-mono text-slate-700">
                          {row[col] === null || row[col] === undefined ? (
                            <span className="text-slate-300">null</span>
                          ) : (
                            String(row[col])
                          )}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
