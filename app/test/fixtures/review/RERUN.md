# Review fixtures for Marsad 50ea098

Repo clone: /tmp/review (bundle /downloads/marsad-branch-6d758819.bundle, HEAD 50ea098)
Run one file:  node /tmp/fx/harness.js <file.pdf|file.epub>
Full suite:    cd /tmp/review && node app/test/run.js

## Verdict table at 50ea098
| file | app verdict | truth |
|---|---|---|
| chrome-ar.pdf | accepted | correct except "إلا باهلل" (was بالله) |
| chrome-ar-2col.pdf | accepted | correct, columns separate |
| libre-ar.pdf | refused | right call; also loses all table digits |
| wk-ar.pdf | ACCEPTED | lam-alef deleted in every word |
| wiki-ar.pdf (23pp, real) | accepted | 2x "اهلل"; table numbers scrambled |
| ar-book.epub | accepted | correct |
| D_vocal.pdf | ACCEPTED | shredded by diacritics; bigram 1.0 |
| D_vocal.epub | accepted | correct |
| C_allah.pdf | ACCEPTED | الله -> اهلل (ToUnicode glyph 0x0426 -> 0644 0644 0647) |
| A_init.pdf | accepted | correct (kills the "word-initial lam-alef" limitation) |
| B_hamza.pdf | accepted | correct |
| E_names.pdf | accepted | correct |
| G_2col.pdf | ACCEPTED | two columns spliced line by line |
| F_mixed.pdf | refused | good Chrome page thrown away with the bad LibreOffice page |
| author wk-ar1.pdf | accepted | contains truncated word "ق بيسيطروا" |
| author chrome-2col.pdf | refused | also shows column interleaving |
| author lo-ar1.pdf | refused | right call |
| author ar-book.pdf / ar-scrambled.pdf | refused | right call |

## Rebuild commands
google-chrome --headless=new --no-sandbox --no-pdf-header-footer --print-to-pdf=out.pdf file:///abs/page.html
soffice --headless --convert-to pdf --outdir . doc.fodt
wkhtmltopdf --enable-local-file-access page.html out.pdf

## Round 2, head 4257728 (rules in both directions)
| file | rule | expectation | actual |
|---|---|---|---|
| M_xobj.pdf | A | should fail | ACCEPTED (text in a Form XObject, page attribution finds no page drawing it) |
| H_grade.pdf | B | should pass | REFUSED (40/63 single-letter grade cells) |
| K2.pdf | B+C | should fail | ACCEPTED (internal deletions, 50 tokens, no single-letter remainder) |
| I2.pdf | C | should pass | REFUSED (115 names on one page, no lam-alef anywhere) |
| wiki-ar pp.1-3 | D | should pass | REFUSED (infobox reads top-to-bottom correctly) |
| L_la.pdf | A | should fail | REFUSED (right verdict, wrong "columns" reason) |
