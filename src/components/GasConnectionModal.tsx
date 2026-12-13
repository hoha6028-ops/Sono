import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Link2,
  RefreshCw,
  Unlink,
  X,
} from 'lucide-react';
import { api, type GasConfigStatus, type GasSourceFiles } from '../api/client';

interface GasConnectionModalProps {
  open: boolean;
  onClose: () => void;
  onConfigUpdated: () => void;
  onNotify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
}

export const GasConnectionModal: React.FC<GasConnectionModalProps> = ({
  open,
  onClose,
  onConfigUpdated,
  onNotify,
}) => {
  const [tab, setTab] = useState<'connect' | 'files'>('connect');
  const [status, setStatus] = useState<GasConfigStatus | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [files, setFiles] = useState<GasSourceFiles | null>(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [activeFile, setActiveFile] = useState<'codeGs' | 'indexHtml'>('codeGs');
  const [copiedFile, setCopiedFile] = useState<'codeGs' | 'indexHtml' | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setLoadingStatus(true);
    api
      .getGasConfig()
      .then((cfg) => {
        setStatus(cfg);
        setUrlInput(cfg.gasWebAppUrl || '');
      })
      .catch((err) => {
        setFeedback({ kind: 'error', text: (err as Error).message });
      })
      .finally(() => setLoadingStatus(false));
  }, [open]);

  useEffect(() => {
    if (!open || tab !== 'files' || files) return;
    setLoadingFiles(true);
    api
      .getGasFiles()
      .then((res) => setFiles(res))
      .catch((err) => onNotify((err as Error).message, 'error'))
      .finally(() => setLoadingFiles(false));
  }, [open, tab, files, onNotify]);

  if (!open) return null;

  const handleTest = async () => {
    if (!urlInput.trim()) {
      setFeedback({
        kind: 'warning',
        text: 'Vui lòng dán đường dẫn Google Apps Script (/exec) trước khi kiểm tra.',
      });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const res = await api.testGasConfig(urlInput.trim());
      setFeedback({
        kind: 'success',
        text: `Kết nối thành công tới cửa hàng "${res.storeName || 'Tạp Hoá'}" (Ngân hàng: ${res.bankId || 'MB'}).`,
      });
    } catch (err) {
      setFeedback({ kind: 'error', text: (err as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.saveGasConfig(urlInput.trim());
      setStatus(res);
      setUrlInput(res.gasWebAppUrl || '');
      if (res.connected) {
        onNotify(
          res.warning || 'Đã kết nối trang web với Google Apps Script!',
          res.warning ? 'warning' : 'success'
        );
      } else {
        onNotify('Đã chuyển sang chế độ dữ liệu mẫu', 'info');
      }
      onConfigUpdated();
      onClose();
    } catch (err) {
      setFeedback({ kind: 'error', text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.saveGasConfig('');
      setStatus(res);
      setUrlInput('');
      onNotify('Đã ngắt kết nối Google Script, dùng dữ liệu mẫu', 'info');
      onConfigUpdated();
      onClose();
    } catch (err) {
      setFeedback({ kind: 'error', text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyFile = async (which: 'codeGs' | 'indexHtml') => {
    if (!files) return;
    const text = which === 'codeGs' ? files.codeGs : files.indexHtml;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFile(which);
      onNotify(
        `Đã sao chép toàn bộ ${which === 'codeGs' ? 'Code.gs' : 'Index.html'}`,
        'success'
      );
      setTimeout(() => setCopiedFile(null), 2000);
    } catch {
      onNotify('Không thể tự động sao chép, hãy dùng nút Tải về.', 'warning');
    }
  };

  const handleDownloadFile = (which: 'codeGs' | 'indexHtml') => {
    if (!files) return;
    const text = which === 'codeGs' ? files.codeGs : files.indexHtml;
    const filename = which === 'codeGs' ? 'Code.gs' : 'Index.html';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gas-modal-title"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="gas-modal-title" className="text-base font-extrabold text-slate-900">
              Kết nối ứng dụng Google Apps Script
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Trang web khách hàng tách riêng — đồng bộ trực tiếp với Google Sheets qua Apps Script
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 flex gap-2 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setTab('connect')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
              tab === 'connect'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>1. Dán link Web App (/exec)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('files')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
              tab === 'files'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>2. Lấy mã Code.gs &amp; Index.html</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'connect' ? (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Current status banner */}
              <div
                className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
                  status?.connected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      status?.connected ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="font-bold truncate">
                    {loadingStatus
                      ? 'Đang kiểm tra cấu hình...'
                      : status?.connected
                      ? 'Đang lấy dữ liệu trực tiếp từ Google Apps Script'
                      : 'Chưa kết nối — đang hiển thị dữ liệu mẫu để xem thử'}
                  </span>
                </div>
                {status?.connected && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDisconnect}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-bold hover:bg-emerald-100/50 shrink-0 cursor-pointer"
                  >
                    <Unlink className="w-3 h-3" />
                    <span>Ngắt kết nối</span>
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="gas-webapp-url"
                  className="block text-xs font-extrabold text-slate-700 mb-1.5"
                >
                  Đường dẫn Google Apps Script Web App (/exec)
                </label>
                <input
                  id="gas-webapp-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Trong ứng dụng Google Script của bạn, chọn <strong>Triển khai &rarr; Ứng dụng web</strong> (quyền truy cập: <strong>Bất kỳ ai / Anyone</strong>) rồi dán link <code>.../exec</code> vào đây.
                </p>
              </div>

              {currentOrigin && (
                <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 px-3.5 py-2.5 text-xs text-blue-900 space-y-1">
                  <p className="font-bold">
                    Link trang web khách hàng của bạn:
                  </p>
                  <p className="font-mono-num text-[11px] break-all select-all">
                    {currentOrigin}
                  </p>
                  <p className="text-[11px] text-blue-800">
                    Hãy dán địa chỉ này vào mục <strong>Cài đặt &rarr; Link Website Khách Hàng</strong> trong ứng dụng Google Script để bấm sao chép link gửi khách nhanh.
                  </p>
                </div>
              )}

              {feedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    feedback.kind === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : feedback.kind === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={testing || saving}
                  onClick={handleTest}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                  <span>{testing ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</span>
                </button>
                <button
                  type="submit"
                  disabled={saving || testing}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu & Kết nối'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <ol className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5 list-decimal list-inside">
                <li>
                  Mở dự án Google Apps Script quản lý Sổ Nợ của cửa hàng (ứng dụng chủ quán chạy riêng trên Google Script).
                </li>
                <li>
                  Cập nhật 2 tệp <strong>Code.gs</strong> và <strong>Index.html</strong> dưới đây để có API đồng bộ nợ + duyệt thanh toán từ khách hàng.
                </li>
                <li>
                  Bấm <strong>Triển khai &rarr; Triển khai mới (Web App)</strong>, mục Ai có quyền truy cập chọn <strong>Bất kỳ ai (Anyone)</strong>.
                </li>
                <li>
                  Sao chép đường dẫn kết thúc bằng <code>/exec</code> dán qua tab <strong>1. Dán link Web App</strong>.
                </li>
              </ol>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveFile('codeGs')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      activeFile === 'codeGs'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Code.gs
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFile('indexHtml')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      activeFile === 'indexHtml'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Index.html
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!files}
                    onClick={() => handleCopyFile(activeFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    {copiedFile === activeFile ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      Sao chép {activeFile === 'codeGs' ? 'Code.gs' : 'Index.html'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!files}
                    onClick={() => handleDownloadFile(activeFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải về</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-3 max-h-64 overflow-auto">
                {loadingFiles ? (
                  <p className="text-xs text-slate-400">Đang tải mã nguồn Google Script...</p>
                ) : (
                  <pre className="text-[11px] font-mono-num whitespace-pre-wrap break-all leading-relaxed">
                    {activeFile === 'codeGs' ? files?.codeGs : files?.indexHtml}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
