import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Landmark,
  Link2,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api, type PublicLookupResponse } from '../api/client';
import type { PaymentMethod, Transaction } from '../types';
import { formatMoney, parseMoney } from '../utils/debtLogic';
import { generateVietQrDataUrl } from '../utils/qrRender';
import { toAsciiSafe } from '../utils/vietqr';

interface CustomerWebPortalProps {
  initialQuery: string;
  initialType?: 'customer' | 'family';
  reloadTrigger?: number;
  onOpenGasSetup: () => void;
  onNotify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
}

export const CustomerWebPortal: React.FC<CustomerWebPortalProps> = ({
  initialQuery,
  initialType,
  reloadTrigger = 0,
  onOpenGasSetup,
  onNotify,
}) => {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [activeType, setActiveType] = useState<'customer' | 'family' | undefined>(initialType);
  const [data, setData] = useState<PublicLookupResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer');
  const [payAmountInput, setPayAmountInput] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedField, setCopiedField] = useState<'acc' | 'content' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSubmittedMsg, setLastSubmittedMsg] = useState('');

  // ATM / Card fields
  const [atmBank, setAtmBank] = useState('VCB');
  const [cardHolder, setCardHolder] = useState('');
  const [cardLast4, setCardLast4] = useState('');

  const loadLookup = useCallback(
    async (q: string, t?: 'customer' | 'family', isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        let res = await api.publicLookup(q, t);
        // When opened at root "/" with no query in demo mode, show KH1888 preview automatically
        if (!q && res.source === 'demo') {
          res = await api.publicLookup('KH1888', 'customer');
          setQueryInput('KH1888');
          setActiveQuery('KH1888');
          setActiveType('customer');
        }
        setData(res);
        setLastSubmittedMsg('');
        if (res.found) {
          const bal =
            res.type === 'family' && res.family
              ? res.family.totalBalance
              : res.customer?.balance || 0;
          setPayAmountInput(bal > 0 ? String(Math.round(bal)) : '');
        }
      } catch (err) {
        onNotify((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    setQueryInput(initialQuery);
    setActiveQuery(initialQuery);
    setActiveType(initialType);
    loadLookup(initialQuery, initialType);
  }, [initialQuery, initialType, reloadTrigger, loadLookup]);

  const targetBalance = useMemo(() => {
    if (!data?.found) return 0;
    if (data.type === 'family' && data.family) return Math.max(0, data.family.totalBalance);
    if (data.type === 'customer' && data.customer) return Math.max(0, data.customer.balance);
    return 0;
  }, [data]);

  const targetCode = useMemo(() => {
    if (!data?.found) return '';
    if (data.type === 'family' && data.family) {
      return 'GD-' + (toAsciiSafe(data.family.name).replace(/\s+/g, '').toUpperCase().slice(0, 8) || 'HO');
    }
    return data.customer?.code || '';
  }, [data]);

  const targetTitle = useMemo(() => {
    if (!data?.found) return '';
    if (data.type === 'family' && data.family) {
      return `${data.family.name} · ${data.family.members.length} thành viên`;
    }
    if (data.customer) {
      return `${data.customer.name} · ${data.customer.code}`;
    }
    return '';
  }, [data]);

  const transferContent = useMemo(() => {
    if (!targetCode) return '';
    return `TTNO ${targetCode}`;
  }, [targetCode]);

  const payAmount = useMemo(() => {
    const parsed = parseMoney(payAmountInput);
    return parsed > 0 ? parsed : 0;
  }, [payAmountInput]);

  useEffect(() => {
    if (!data?.found || !data.store.bankInfo.id || !data.store.bankInfo.no) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    generateVietQrDataUrl(
      data.store.bankInfo.id,
      data.store.bankInfo.no,
      payAmount,
      transferContent,
      240
    ).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [data, payAmount, transferContent]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = queryInput.trim();
    if (!clean) {
      onNotify('Vui lòng nhập mã khách hàng hoặc số điện thoại', 'warning');
      return;
    }
    setActiveQuery(clean);
    setActiveType(undefined);
    const url = new URL(window.location.href);
    url.searchParams.delete('gd');
    url.searchParams.set('kh', clean);
    window.history.replaceState({}, '', url.toString());
    loadLookup(clean, undefined);
  };

  const handleCopy = async (text: string, field: 'acc' | 'content') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      onNotify('Đã sao chép vào bộ nhớ tạm', 'success');
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      onNotify('Không thể tự động sao chép, vui lòng giữ để copy', 'warning');
    }
  };

  const handleSubmitPayment = async () => {
    if (!data?.found) return;
    if (payAmount <= 0) {
      onNotify('Vui lòng nhập số tiền cần thanh toán lớn hơn 0', 'warning');
      return;
    }
    if (paymentMethod !== 'bank_transfer' && !cardHolder.trim()) {
      onNotify('Vui lòng nhập tên chủ thẻ', 'warning');
      return;
    }

    const targetType = data.type === 'family' ? 'family' : 'customer';
    const targetId =
      targetType === 'family' ? data.family!.slug : data.customer!.code;

    setSubmitting(true);
    try {
      const res = await api.submitPublicPayment({
        targetType,
        targetId,
        amount: payAmount,
        method: paymentMethod,
        transferContent,
        payerNote:
          paymentMethod === 'bank_transfer'
            ? undefined
            : `${atmBank} ${cardHolder.trim()} *${cardLast4 || '8888'}`,
      });
      setData(res.lookupResult);
      const nextBal =
        res.lookupResult.type === 'family'
          ? res.lookupResult.family?.totalBalance || 0
          : res.lookupResult.customer?.balance || 0;
      setPayAmountInput(nextBal > 0 ? String(Math.round(nextBal)) : '');

      if (res.autoApproved) {
        const msg = `Thanh toán thành công ${formatMoney(payAmount)}! Công nợ đã được cập nhật.`;
        setLastSubmittedMsg(msg);
        onNotify(msg, 'success');
      } else {
        const msg = `Đã gửi xác nhận chuyển khoản ${formatMoney(payAmount)}. Cửa hàng sẽ kiểm tra và gạch nợ ngay.`;
        setLastSubmittedMsg(msg);
        onNotify(msg, 'success');
      }
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const combinedHistory = useMemo(() => {
    if (!data?.found) return [];
    if (data.type === 'customer' && data.customer) {
      return [...(data.customer.history || [])].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
    }
    if (data.type === 'family' && data.family) {
      const rows: (Transaction & { memberName: string })[] = [];
      data.family.members.forEach((m) => {
        (m.history || []).forEach((tx) => {
          rows.push({ ...tx, memberName: m.name });
        });
      });
      return rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }
    return [];
  }, [data]);

  const store = data?.store;
  const cleanPhone = (store?.storePhone || '').replace(/\D/g, '');

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 pb-14">
      {/* Top Header matching Sobanhang style */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center font-extrabold text-emerald-700 overflow-hidden shrink-0">
              {store?.storeLogo ? (
                <img
                  src={store.storeLogo}
                  alt={store.storeName}
                  className="w-full h-full object-cover"
                />
              ) : (
                'TH'
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                Sổ nợ {store?.storeName || 'Tạp Hoá Tiếng Hoa'}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {store?.storeSubtitle || 'Tạp hoá Tiếng Hoa ©'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadLookup(activeQuery, activeType, true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* Search / Lookup Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="bg-white rounded-2xl border border-slate-200/90 p-3 flex items-center gap-2 shadow-2xs"
        >
          <Search className="w-4 h-4 text-slate-400 ml-2 shrink-0" />
          <input
            type="text"
            aria-label="Nhập mã khách hàng hoặc số điện thoại để tra cứu nợ"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Nhập mã KH (VD: KH1888) hoặc SĐT để xem công nợ..."
            className="w-full text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none py-1.5"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Tra cứu
          </button>
        </form>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 font-semibold">
            Đang tải thông tin công nợ...
          </div>
        ) : !data?.found ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <p className="text-base font-extrabold text-slate-900">
              {activeQuery
                ? `Không tìm thấy hồ sơ cho "${activeQuery}"`
                : 'Tra cứu công nợ & thanh toán trực tuyến'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Nhập mã khách hàng (ví dụ: <strong className="font-mono-num">KH1888</strong>) hoặc số điện thoại bạn đã đăng ký với cửa hàng để xem chi tiết dư nợ và quét mã VietQR thanh toán.
            </p>
            {data?.source !== 'gas' && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput('KH1888');
                    setActiveQuery('KH1888');
                    setActiveType('customer');
                    loadLookup('KH1888', 'customer');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Xem mẫu: KH1888
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput('Nhà Cô Lan');
                    setActiveQuery('Nhà Cô Lan');
                    setActiveType('family');
                    loadLookup('Nhà Cô Lan', 'family');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Xem mẫu hộ: Nhà Cô Lan
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Customer / Family Summary Card */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-6 text-center shadow-2xs">
              <p className="text-sm font-bold text-slate-600">{targetTitle}</p>
              <p className="text-xs font-bold text-slate-500 tracking-wide uppercase mt-1">
                Dư nợ hiện tại
              </p>
              <p
                data-testid="portal-balance"
                className={`text-4xl sm:text-5xl font-extrabold mt-2 tracking-tight tabular-nums ${
                  targetBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {formatMoney(targetBalance)}
              </p>

              {data.type === 'family' && data.family && (
                <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap justify-center gap-3 text-xs">
                  {data.family.members.map((m) => (
                    <span key={m.id} className="text-slate-600 font-semibold">
                      {m.name}:{' '}
                      <strong
                        className={`tabular-nums ${
                          m.balance > 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatMoney(m.balance)}
                      </strong>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Pending confirmations notice */}
            {data.pendingSubmissions.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
                <p className="font-extrabold">
                  Đã ghi nhận xác nhận thanh toán của bạn
                </p>
                {data.pendingSubmissions.map((p) => (
                  <p key={p.id}>
                    Khoản <strong className="tabular-nums">{formatMoney(p.amount)}</strong> (Nội dung:{' '}
                    <span className="font-mono-num font-bold">{p.transferContent}</span>) đang chờ cửa hàng đối chiếu và gạch nợ.
                  </p>
                ))}
              </div>
            )}

            {/* Payment Methods Section */}
            <section className="space-y-3">
              <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider px-1">
                Thanh toán qua
              </h2>

              <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs divide-y divide-slate-200/80">
                {/* Method 1: Bank Transfer (VietQR) */}
                <div className="p-4 sm:p-5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank_transfer')}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-slate-900">
                          Chuyển khoản ngân hàng
                        </span>
                        <span className="text-[11px] font-bold text-white bg-rose-500 px-2 py-0.5 rounded">
                          Miễn phí
                        </span>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'bank_transfer'
                          ? 'border-blue-600'
                          : 'border-slate-300'
                      }`}
                    >
                      {paymentMethod === 'bank_transfer' && (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      )}
                    </span>
                  </button>

                  {paymentMethod === 'bank_transfer' && (
                    <div className="mt-5 space-y-5">
                      {/* Amount row */}
                      <div className="space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                          <label
                            htmlFor="portal-pay-amount"
                            className="text-xs sm:text-sm font-semibold text-slate-600 shrink-0"
                          >
                            Số tiền trả:
                          </label>
                          <input
                            id="portal-pay-amount"
                            type="number"
                            min={0}
                            step={1000}
                            value={payAmountInput}
                            onChange={(e) => setPayAmountInput(e.target.value)}
                            placeholder="0"
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base font-bold text-slate-900 tabular-nums focus:outline-none focus:border-blue-600"
                          />
                        </div>

                        {targetBalance > 0 && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setPayAmountInput(String(Math.round(targetBalance)))}
                              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              Trả hết ({formatMoney(targetBalance)})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPayAmountInput(String(Math.round(targetBalance / 2)))
                              }
                              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              Trả 50%
                            </button>
                          </div>
                        )}
                      </div>

                      {/* VietQR Card */}
                      <div className="flex justify-center">
                        <div className="w-64 rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs">
                          <div className="flex items-center justify-center mb-2 tracking-tight">
                            <span className="text-base font-black text-rose-600">V</span>
                            <span className="text-sm font-extrabold text-blue-900">IETQR</span>
                          </div>
                          {qrDataUrl ? (
                            <img
                              src={qrDataUrl}
                              alt="Mã VietQR thanh toán công nợ"
                              className="w-44 h-44 mx-auto object-contain"
                            />
                          ) : (
                            <div className="w-44 h-44 mx-auto bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-400">
                              Chưa có mã QR
                            </div>
                          )}
                          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] font-bold text-slate-600 flex items-center justify-center gap-2">
                            <span className="text-blue-700 font-extrabold">napas 247</span>
                            <span className="text-slate-300">|</span>
                            <span className="text-slate-900 font-extrabold">
                              {store?.bankInfo.id}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-slate-800 mt-1">
                            {store?.bankInfo.name}
                          </p>
                          <p className="text-[11px] font-mono-num text-slate-500">
                            {store?.bankInfo.no}
                          </p>
                          <p className="text-[11px] font-bold text-slate-700 mt-0.5 tabular-nums">
                            Số tiền: {payAmount.toLocaleString('vi-VN')} VND
                          </p>
                        </div>
                      </div>

                      {/* Bank details summary table */}
                      <div className="rounded-xl border border-slate-200 divide-y divide-dashed divide-slate-200 text-xs sm:text-sm">
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-500">Ngân hàng:</span>
                          <span className="font-extrabold text-slate-900">
                            {store?.bankInfo.id}
                          </span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-500">Số tài khoản:</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-extrabold text-slate-900">
                              {store?.bankInfo.no}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(store?.bankInfo.no || '', 'acc')}
                              aria-label="Sao chép số tài khoản"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                            >
                              {copiedField === 'acc' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-500">Chủ TK:</span>
                          <span className="font-extrabold text-slate-900">
                            {store?.bankInfo.name}
                          </span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-500">Số tiền:</span>
                          <span className="font-extrabold text-rose-600 tabular-nums">
                            {formatMoney(payAmount)}
                          </span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-500">Nội dung CK:</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-extrabold text-blue-600">
                              {transferContent}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(transferContent, 'content')}
                              aria-label="Sao chép nội dung chuyển khoản"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                            >
                              {copiedField === 'content' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={submitting || payAmount <= 0}
                        onClick={handleSubmitPayment}
                        className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {submitting ? 'Đang gửi xác nhận...' : 'Tôi đã chuyển khoản xong'}
                        </span>
                      </button>

                      {lastSubmittedMsg && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                          {lastSubmittedMsg}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Method 2: ATM Card */}
                <div className="p-4 sm:p-5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('atm_card')}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                        <Landmark className="w-5 h-5" />
                      </div>
                      <span className="font-bold text-sm sm:text-base text-slate-900">
                        Thẻ ATM nội địa
                      </span>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'atm_card' ? 'border-blue-600' : 'border-slate-300'
                      }`}
                    >
                      {paymentMethod === 'atm_card' && (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      )}
                    </span>
                  </button>

                  {paymentMethod === 'atm_card' && (
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="atm-bank" className="block text-xs font-bold text-slate-600 mb-1">
                            Ngân hàng phát hành
                          </label>
                          <select
                            id="atm-bank"
                            value={atmBank}
                            onChange={(e) => setAtmBank(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                          >
                            <option value="VCB">Vietcombank</option>
                            <option value="MB">MB Bank</option>
                            <option value="BIDV">BIDV</option>
                            <option value="TCB">Techcombank</option>
                            <option value="ICB">VietinBank</option>
                            <option value="VBA">Agribank</option>
                            <option value="ACB">ACB</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="atm-amount" className="block text-xs font-bold text-slate-600 mb-1">
                            Số tiền trả (VNĐ)
                          </label>
                          <input
                            id="atm-amount"
                            type="number"
                            min={0}
                            value={payAmountInput}
                            onChange={(e) => setPayAmountInput(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="atm-holder" className="block text-xs font-bold text-slate-600 mb-1">
                            Tên chủ thẻ (không dấu) *
                          </label>
                          <input
                            id="atm-holder"
                            type="text"
                            value={cardHolder}
                            onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                            placeholder="NGUYEN VAN A"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold uppercase"
                          />
                        </div>
                        <div>
                          <label htmlFor="atm-last4" className="block text-xs font-bold text-slate-600 mb-1">
                            4 số cuối thẻ
                          </label>
                          <input
                            id="atm-last4"
                            type="text"
                            maxLength={4}
                            value={cardLast4}
                            onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                            placeholder="1234"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num font-bold"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting || payAmount <= 0}
                        onClick={handleSubmitPayment}
                        className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold text-sm cursor-pointer"
                      >
                        {submitting
                          ? 'Đang xử lý thanh toán...'
                          : `Thanh toán ${formatMoney(payAmount)} qua Thẻ ATM`}
                      </button>
                    </div>
                  )}
                </div>

                {/* Method 3: Visa / Mastercard */}
                <div className="p-4 sm:p-5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('intl_card')}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <span className="font-bold text-sm sm:text-base text-slate-900">
                        Thẻ quốc tế Visa / Mastercard
                      </span>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'intl_card' ? 'border-blue-600' : 'border-slate-300'
                      }`}
                    >
                      {paymentMethod === 'intl_card' && (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      )}
                    </span>
                  </button>

                  {paymentMethod === 'intl_card' && (
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="intl-holder" className="block text-xs font-bold text-slate-600 mb-1">
                            Tên trên thẻ *
                          </label>
                          <input
                            id="intl-holder"
                            type="text"
                            value={cardHolder}
                            onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                            placeholder="NGUYEN VAN A"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold uppercase"
                          />
                        </div>
                        <div>
                          <label htmlFor="intl-amount" className="block text-xs font-bold text-slate-600 mb-1">
                            Số tiền thanh toán (VNĐ)
                          </label>
                          <input
                            id="intl-amount"
                            type="number"
                            min={0}
                            value={payAmountInput}
                            onChange={(e) => setPayAmountInput(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold tabular-nums"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting || payAmount <= 0}
                        onClick={handleSubmitPayment}
                        className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-sm cursor-pointer"
                      >
                        {submitting
                          ? 'Đang xử lý...'
                          : `Thanh toán ${formatMoney(payAmount)} qua Visa / Mastercard`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Transaction History */}
            <section className="space-y-3">
              <h2 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider px-1">
                Lịch sử {combinedHistory.length} giao dịch
              </h2>

              {combinedHistory.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 py-8 px-4 text-center text-xs sm:text-sm text-slate-500 font-medium">
                  Chưa có giao dịch phát sinh
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 overflow-hidden">
                  {combinedHistory.map((tx) => {
                    const isDebt = tx.type === 'thu';
                    const memberName = 'memberName' in tx ? (tx as { memberName: string }).memberName : '';
                    return (
                      <div
                        key={tx.id}
                        className="px-4 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {memberName ? `${memberName}: ` : ''}
                            {tx.note || (isDebt ? 'Ghi nợ hàng' : 'Thanh toán nợ')}
                          </p>
                          <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                            {tx.date}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-extrabold tabular-nums shrink-0 ${
                            isDebt ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {isDebt ? '+' : '-'}
                          {formatMoney(tx.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* Store Contact Footer Card matching screenshot */}
        {store && (
          <footer className="bg-white rounded-2xl border border-slate-200/90 p-5 text-center space-y-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Địa chỉ: {store.storeAddress}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {cleanPhone && (
                <a
                  href={`tel:${cleanPhone}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-800"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Gọi {store.storePhone}</span>
                </a>
              )}
              {cleanPhone && (
                <a
                  href={`https://zalo.me/${cleanPhone}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-800"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Nhắn Zalo</span>
                </a>
              )}
            </div>
          </footer>
        )}

        {/* Discrete Shop Owner Google Script Setup Trigger */}
        <div className="pt-1 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
          <span>
            {data?.source === 'gas'
              ? 'Đang đồng bộ trực tiếp từ Google Apps Script'
              : 'Chế độ dữ liệu mẫu'}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenGasSetup}
            className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-blue-700 underline underline-offset-2 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Kết nối Google Script</span>
          </button>
        </div>
      </main>
    </div>
  );
};
