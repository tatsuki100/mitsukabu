// ========================================
// src/app/cross_v/page.tsx
// クロスV銘柄一覧ページ
// ========================================

'use client';

import { Suspense } from 'react';
import { useStockDataStorage } from '@/hooks/useStockDataStorage';
import { useStockScreening } from '@/hooks/useStockScreening';
import { usePagination } from '@/hooks/usePagination';
import StockCard from '@/components/StockCard';
import Pagination from '@/components/Pagination';
import SearchBox from '@/components/SearchBox';
import FloatingPageNav from '@/components/FloatingPageNav';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useMemo } from 'react';
import { TrendingUp, Search } from 'lucide-react';
import { StockLoading, StockError, StockNoData } from '@/components/StockStatusMessages';

// トレンド確認期間のデフォルト値（営業日）
const DEFAULT_TREND_WINDOW = 15;

const CrossVContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  // localStorage管理
  const {
    loading,
    error,
    isDataAvailable,
    dataAge
  } = useStockDataStorage();

  // URLから適用中のトレンド確認期間を取得（未指定・不正値はデフォルトを使用）
  const trendWindowParam = searchParams.get('trendWindow');
  const parsedTrendWindow = trendWindowParam ? parseInt(trendWindowParam, 10) : NaN;
  const appliedTrendWindow =
    Number.isInteger(parsedTrendWindow) && parsedTrendWindow >= 1
      ? parsedTrendWindow
      : DEFAULT_TREND_WINDOW;

  // 入力欄用のドラフト値（「適用」ボタンを押すまでは計算に反映しない）
  const [draftTrendWindow, setDraftTrendWindow] = useState<string>(String(appliedTrendWindow));

  // 「適用」ボタン押下時：URLのtrendWindowを更新（ページは1ページ目にリセット）
  const handleApplyTrendWindow = () => {
    const value = parseInt(draftTrendWindow, 10);
    if (!Number.isInteger(value) || value < 1) return;

    const params = new URLSearchParams(searchParams.toString());
    if (value === DEFAULT_TREND_WINDOW) {
      params.delete('trendWindow'); // デフォルト値の場合はURLをきれいに
    } else {
      params.set('trendWindow', String(value));
    }
    params.delete('page');

    const newUrl = params.toString() ? `/cross_v?${params.toString()}` : '/cross_v';
    router.replace(newUrl, { scroll: false });
  };

  // スクリーニング機能
  const { crossVStocks, crossVCount } = useStockScreening({ crossVTrendWindow: appliedTrendWindow });

  // 検索機能用のstate
  const [searchQuery, setSearchQuery] = useState('');

  // 検索結果をメモ化（パフォーマンス最適化）
  const filteredStocks = useMemo(() => {
    if (!searchQuery.trim()) {
      return crossVStocks;
    }

    const query = searchQuery.trim().toLowerCase();
    return crossVStocks.filter(stock => {
      // 銘柄コードと銘柄名の両方で検索
      const codeMatch = stock.code.toLowerCase().includes(query);
      const nameMatch = stock.name.toLowerCase().includes(query);
      return codeMatch || nameMatch;
    });
  }, [crossVStocks, searchQuery]);

  // ページネーション機能（カスタムHook）
  const pagination = usePagination({
    items: filteredStocks,
    searchQuery: searchQuery,
  });

  // 表示する銘柄をslice
  const displayStocks = filteredStocks.slice(pagination.startIndex, pagination.endIndex);

  // 検索が有効かどうかを判定
  const isSearchActive = searchQuery.trim().length > 0;

  // 検索クリアハンドラー
  const handleClearSearch = () => {
    setSearchQuery('');
  };

  // トレンド確認期間の入力UI（検索結果の有無に関わらず共通で表示）
  const trendWindowControl = (
    <div className="flex items-center gap-2">
      <label htmlFor="trend-window-input" className="text-sm text-gray-600 whitespace-nowrap">
        前提上昇期間（営業日）
      </label>
      <input
        id="trend-window-input"
        type="number"
        min={1}
        step={1}
        value={draftTrendWindow}
        onChange={(e) => setDraftTrendWindow(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            handleApplyTrendWindow();
          }
        }}
        className="border rounded-md p-2 w-20 text-sm"
      />
      <button
        onClick={handleApplyTrendWindow}
        className="bg-blue-500 hover:bg-blue-700 text-white text-sm py-2 px-4 rounded"
      >
        適用
      </button>
    </div>
  );

  // ローディング中
  if (loading) return <StockLoading />;

  // エラー時
  if (error) return <StockError error={error} />;

  // データがない場合
  if (!isDataAvailable) return <StockNoData />;

  // クロスV銘柄がない場合
  if (crossVCount === 0) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold flex items-center">
            <TrendingUp className="w-6 h-6 mr-2 text-red-500" />
            クロスV銘柄
          </h2>
        </div>
        
        {/* トレンド確認期間設定 */}
        <div className="mb-6">
          {trendWindowControl}
        </div>

        <div className="bg-gray-100 border border-gray-300 text-gray-700 px-6 py-8 rounded-lg text-center">
          <TrendingUp className="w-12 h-12 mx-auto mb-4 text-gray-400" />
          <h3 className="text-xl font-bold mb-2">クロスV銘柄がありません</h3>
          {/* <p className="mb-4">現在、クロスV条件に該当する銘柄はありません。</p> */}
          <div className="mt-4 text-sm text-gray-600">
            <p>【クロスV条件】</p>
            <p>・短期移動平均線（5日）が中期移動平均線（25日）または長期移動平均線（75日）の下にある</p>
          </div>
          <button
            onClick={() => router.push('/')}
            className="bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded mt-4"
          >
            全銘柄一覧を見る
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* ヘッダー */}
      <div className="mb-4">
        <h2 className="text-2xl font-bold flex items-center">
          <TrendingUp className="w-6 h-6 mr-2 text-red-500" />
          クロスV銘柄
        </h2>
        <div className="flex justify-between items-center mt-2">
          <div className="text-sm text-gray-500">
            <p className='mb-1'>最終更新：{dataAge}</p>
            <p>
              {isSearchActive ? (
                <>
                  検索結果：{pagination.startIndex + 1}〜{pagination.endIndex}銘柄 / {pagination.totalItems}銘柄
                  <span className="ml-2 text-blue-600">（全{crossVCount}銘柄中）</span>
                </>
              ) : (
                `${pagination.startIndex + 1}〜${pagination.endIndex}銘柄 / ${pagination.totalItems}銘柄`
              )}
            </p>
          </div>
          {/* <div className="space-x-2">
            <button
              onClick={() => window.location.reload()}
              className="bg-blue-500 hover:bg-blue-700 text-white text-sm py-1 px-3 rounded"
            >
              画面更新
            </button>
          </div> */}
        </div>
      </div>

      {/* 検索ボックス・トレンド確認期間設定 */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1">
          <SearchBox
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={handleClearSearch}
          />
        </div>
        {trendWindowControl}
      </div>

      {/* 検索結果がない場合の表示 */}
      {isSearchActive && pagination.totalItems === 0 ? (
        <div className="bg-gray-100 border border-gray-300 text-gray-700 px-6 py-8 rounded-lg text-center">
          <Search className="w-12 h-12 mx-auto mb-4 text-gray-400" />
          <h3 className="text-xl font-bold mb-2">検索結果が見つかりません</h3>
          <p className="mb-4">「{searchQuery}」に該当する銘柄がありません。</p>
          <div className="text-sm text-gray-600 mb-4">
            <p>・銘柄コードは4桁の英数字で入力してください（例：7203、417A）</p>
            <p>・銘柄名は一部だけでも検索できます（例：トヨタ）</p>
          </div>
          <button
            onClick={handleClearSearch}
            className="bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
          >
            検索をクリア
          </button>
        </div>
      ) : (
        <>
          {/* ページネーション（上部） */}
          <div className="mb-6">
            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={pagination.handlePageChange}
              getPageNumbers={pagination.getPageNumbers}
            />
          </div>

          {/* 銘柄カード一覧 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {displayStocks.map((stock) => (
              <StockCard
                key={stock.code}
                stock={stock}
                linkPrefix="cross_v"
                linkQuery={`trendWindow=${appliedTrendWindow}`}
              />
            ))}
          </div>

          {/* ページネーション（下部） */}
          <div className="mt-8">
            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={pagination.handlePageChange}
              getPageNumbers={pagination.getPageNumbers}
            />
          </div>

          {/* フローティングページナビ（PC専用） */}
          <FloatingPageNav
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            onPageChange={pagination.handlePageChange}
          />
        </>
      )}
    </div>
  );
};

// Suspenseでラップしたページコンポーネント
const CrossVPage = () => {
  return (
    <Suspense fallback={<StockLoading />}>
      <CrossVContent />
    </Suspense>
  );
};

export default CrossVPage;