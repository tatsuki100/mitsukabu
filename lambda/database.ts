// ========================================
// lambda/database.ts
// Neon DB接続 + トランザクションUPSERT + CSVにない銘柄の削除 + revalidate呼び出し
// ========================================

import { neon } from '@neondatabase/serverless';
import { DailyData } from './convertData';

// 成功した銘柄のデータ型
export type SuccessfulStockResult = {
  stockCode: string;
  stockName: string;
  dailyData: DailyData[];
};

// 全銘柄データを一括トランザクションUPSERT + CSVにない銘柄を削除
// csvStockCodes: CSVに載っている全銘柄コード（取得に失敗した銘柄も含む）。nullの場合は削除を行わない
// 注意: stock_dataから削除すると、外部キー制約（ON DELETE CASCADE）により
//       その銘柄の観察・検討・保有・メモも全ユーザー分が削除される
export const saveAllStocksToDb = async (
  results: SuccessfulStockResult[],
  csvStockCodes: string[] | null
): Promise<void> => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not set');
  }

  const sql = neon(databaseUrl);

  console.log(`DB保存開始: ${results.length}銘柄をトランザクションでUPSERT`);

  const upsertQueries = results.map(result =>
    sql`INSERT INTO stock_data (stock_code, stock_name, daily_data, last_update)
    VALUES (${result.stockCode}, ${result.stockName}, ${JSON.stringify(result.dailyData)}, CURRENT_TIMESTAMP)
    ON CONFLICT (stock_code)
    DO UPDATE SET
      stock_name = EXCLUDED.stock_name,
      daily_data = EXCLUDED.daily_data,
      last_update = CURRENT_TIMESTAMP`
  );

  // CSVにない銘柄（JPX400から除外された銘柄）を削除するクエリ
  const deleteQueries = csvStockCodes === null ? [] : [
    sql`DELETE FROM stock_data
    WHERE stock_code <> ALL(${csvStockCodes}::text[])
    RETURNING stock_code, stock_name`
  ];

  // sql.transaction() で全銘柄のUPSERTと削除を一括実行
  // 全てのクエリが成功した場合のみCOMMITされ、エラー時は自動ROLLBACK
  const queryResults = await sql.transaction([...upsertQueries, ...deleteQueries]);

  console.log(`DB保存完了: ${results.length}銘柄`);

  if (csvStockCodes !== null) {
    // 削除クエリはトランザクションの最後に実行しているため、結果も最後の要素に入る
    const deletedRows = queryResults[queryResults.length - 1] as { stock_code: string; stock_name: string }[];
    console.log(`CSVにない銘柄を削除: ${deletedRows.length}銘柄`);
    if (deletedRows.length > 0) {
      console.log('削除銘柄:', deletedRows.map(row => `${row.stock_code}(${row.stock_name})`).join(', '));
    }
  }
};

// Vercelのキャッシュを破棄（Lambda DB更新成功後に呼ぶ）
export const callRevalidateEndpoint = async (): Promise<void> => {
  const revalidateUrl = process.env.REVALIDATE_URL;
  const revalidateSecret = process.env.REVALIDATE_SECRET;

  if (!revalidateUrl || !revalidateSecret) {
    console.log('REVALIDATE_URL or REVALIDATE_SECRET が未設定のため、キャッシュ破棄をスキップ');
    return;
  }

  console.log(`キャッシュ破棄リクエスト: ${revalidateUrl}`);

  const response = await fetch(revalidateUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: revalidateSecret }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`キャッシュ破棄失敗: ${response.status} ${body}`);
  }

  const result = await response.json();
  console.log('キャッシュ破棄完了:', result);
};
