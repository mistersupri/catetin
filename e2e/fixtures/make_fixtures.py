"""Builds the synthetic e-statements and spreadsheet used by the import e2e tests.

Everything here is made up: names, account numbers and amounts. The layouts only imitate the real documents
(column order, date and number formats, multi-line records). Run: python3 e2e/fixtures/make_fixtures.py
"""
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from openpyxl import Workbook
import datetime as dt

OUT = Path(__file__).parent


def pdf(name, pages):
    c = canvas.Canvas(str(OUT / name), pagesize=A4)
    for lines in pages:
        y = 800
        for cols in lines:
            for x, text, *right in cols:
                c.setFont('Helvetica', 8)
                if right:
                    c.drawRightString(x, y, text)
                else:
                    c.drawString(x, y, text)
            y -= 12
        c.showPage()
    c.save()


# ---- Jago "Main Pocket"
pdf('jago-contoh.pdf', [[
    [(30, 'Budi Contoh')], [(30, 'Main Pocket 5551234')],
    [(30, 'Latest Balance per 31 Dec 2026 IDR 1.475.686,61')], [],
    [(30, 'Date & Time'), (110, 'Source/Destination'), (230, 'Transaction Details'), (330, 'Notes'), (470, 'Amount', 1), (560, 'Balance', 1)], [],
    [(30, 'March 2026')], [],
    [(30, '02 Mar 2026'), (110, 'Incoming Transfer'), (230, 'BCA Digital'), (470, '+1.000.000', 1), (560, '1.500.000', 1)],
    [(30, '08:00'), (110, 'Budi Contoh 0003'), (230, 'ID# 111-AB')], [],
    [(30, '03 Mar 2026'), (110, 'Payment with Jago Pay'), (230, 'GoPay'), (330, 'Kopi'), (470, '-25.000', 1), (560, '1.475.000', 1)],
    [(30, '09:30'), (110, 'GOPAY 0851'), (230, 'ID# 222-CD')], [],
    [(30, '04 Mar 2026'), (110, 'Interest'), (470, '+686,61', 1), (560, '1.475.686,61', 1)],
    [(30, '00:05'), (110, 'Bunga_Tabungan'), (230, 'ID# 333-EF')],
]])

# ---- blu by BCA Digital
pdf('blu-contoh.pdf', [[
    [(30, 'blu by BCA Digital')], [(30, 'bluAccount - 0003 2709 9999')], [],
    [(30, 'Tanggal & Jam'), (130, 'Keterangan'), (430, 'Nominal', 1), (560, 'Sisa Saldo', 1)], [],
    [(30, '02 Mar 2026'), (130, 'Transfer ke Jago')], [(30, '08:00')],
    [(430, '- 1.000.000,00', 1), (560, '2.000.000,00', 1)], [(130, 'Jago 5551234 | 1796')], [],
    [(30, '05 Mar 2026'), (130, 'Gaji Maret')], [(30, '10:00')],
    [(430, '6.000.000,00', 1), (560, '8.000.000,00', 1)], [(130, 'PT Contoh Makmur | 1796')],
]])

# ---- BSI
pdf('bsi-contoh.pdf', [[
    [(30, 'LAPORAN REKENING')], [(30, 'PERIODE LAPORAN: 01 Mar - 31 Mar 2026')], [(30, 'SALDO BULAN LALU Rp 100.000,00')], [],
    [(30, 'Date & Time'), (110, 'Detail Transaksi'), (290, 'No Reff'), (400, 'Debit', 1), (470, 'Kredit', 1), (560, 'Saldo', 1)], [],
    [(30, '03 Mar 2026'), (110, 'Dana Keluar Adm BSINet'), (290, '123456789012'), (400, '2.500,00', 1), (470, '0,00', 1), (560, '97.500,00', 1)], [(30, '07:00')], [],
    [(30, '06 Mar 2026'), (110, 'Dana Masuk Terima dari teman'), (290, '123456789013'), (400, '0,00', 1), (470, '50.000,00', 1), (560, '147.500,00', 1)], [(30, '12:00')], [],
    [(30, 'Saldo Akhir Rp 147.500,00')],
]])

# ---- Bibit
pdf('bibit-contoh.pdf', [[
    [(30, 'PT BIBIT TUMBUH BERSAMA')], [(30, 'Transaction History • 01 Jan 2026 – 28 Dec 2026')], [],
    [(30, 'Mutual Fund - IDR')],
    [(30, 'Txn. Date'), (110, 'Name'), (270, 'Type'), (350, 'Unit', 1), (420, 'NAV', 1), (490, 'Buy Value', 1), (560, 'Sell Value', 1)],
    [(30, '15 Jan 2026'), (110, 'Fund Uang Contoh'), (270, 'Buy'), (350, '1,000.5000', 1), (420, '1,500.0000', 1), (490, '1,500,750', 1), (560, '-', 1)],
    [(30, '20 Feb 2026'), (110, 'Fund Uang Contoh'), (270, 'Sell'), (350, '500.2500', 1), (420, '1,510.0000', 1), (490, '-', 1), (560, '755,377', 1)],
    [(30, '21 Feb 2026'), (110, 'Dana Lama Sekali'), (270, 'Sell'), (350, '10.0000', 1), (420, '1,000.0000', 1), (490, '-', 1), (560, '10,000', 1)],
    [(30, 'Total'), (490, 'Rp1,500,750', 1), (560, 'Rp765,377', 1)], [],
    [(30, 'Pending Mutual Fund - IDR')],
    [(30, 'Txn. Date'), (110, 'Name'), (270, 'Type'), (490, 'Buy Value', 1), (560, 'Est. Sell Value', 1)],
    [(30, '27 Dec 2026'), (110, 'Fund Tertunda'), (270, 'Buy'), (490, '1,000,000', 1), (560, '-', 1)], [],
    [(30, 'SBN Retail - Coupon Disbursed')],
    [(30, '10 Jan 2026'), (110, 'ST014-T2'), (270, 'Coupon'), (350, '50', 1), (420, '6.5%', 1), (560, '243,765', 1)], [],
    [(30, 'FR Bonds - Transaction')],
    [(30, '18 Aug 2026'), (100, '20 Aug 2026'), (170, 'PBS030'), (240, 'Buy'), (300, '35', 1), (370, '98.15%', 1), (470, '34,352,500', 1), (560, '-', 1)],
]])

# ---- Excel ledger in the style of a hand-made recap (made-up rows)
wb = Workbook()
ws = wb.active
ws.title = 'Ringkasan'
ws.append(['Rekap contoh'])
ws.append(['Jumlah baris', 5])
led = wb.create_sheet('Mutasi gabungan')
led.append(['ID', 'Rekening', 'Tanggal', 'Bulan', 'Kategori', 'Keterangan', 'Masuk', 'Keluar', 'Saldo e-statement', 'Status', 'ID pasangan'])
rows = [
    ('J-1', 'Jago', dt.datetime(2026, 3, 2), 'Dari rekening sendiri', 'Dari blu', 1_000_000, None, 'B-1'),
    ('B-1', 'blu', dt.datetime(2026, 3, 2), 'Ke rekening sendiri', 'Ke Jago', None, 1_000_000, 'J-1'),
    ('B-2', 'blu', dt.datetime(2026, 3, 5), 'Gaji', 'Gaji Maret', 6_000_000, None, None),
    ('J-2', 'Jago', dt.datetime(2026, 3, 3), 'Makan & minum', 'Kopi pagi', None, 25_000, None),
    ('J-3', 'Jago', dt.datetime(2026, 3, 9), 'Makan & minum', 'Nasi padang', None, 32_000, None),
    ('B-3', 'blu', dt.datetime(2026, 3, 10), 'Bensin', 'Isi bensin', None, 100_000, None),
]
for i, (rid, acc, d, cat, note, inn, out, pair) in enumerate(rows):
    led.append([rid, acc, d, d.strftime('%Y-%m'), cat, note, inn, out, None, 'Transaksi biasa', pair])
    led.cell(row=i + 2, column=3).number_format = 'dd/mm/yyyy'
wb.save(OUT / 'rekap-contoh.xlsx')
print('ok')
