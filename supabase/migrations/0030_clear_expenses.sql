-- One-off data reset requested 10 Dec 2026: remove all expenses and their ledger lines.
delete from ledger_entries where source_type = 'expense';
delete from notifications where source_type = 'expenses';
delete from expenses;
