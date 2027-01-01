## matter.js: 2,410 reads, one engine, every read live

Measured: 1,020 read word chunks (16,696,612 words written of 16,711,680), 563 string chunks, 1,583 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 16,695,826 | 1.000 | 1,020 | 0 | 563 | 1,583 | 0.66 | 99,772 | 16,711,680 | 1.000 |
| C: 2-word entries in the shared word chunks | 10,974,454 | 0.657 | 670 | 0 | 563 | 1,233 | 0.51 | 128,094 | 10,977,280 | 0.657 |
| E, b′: 2-word entries in sized chunks of each read's own | 10,974,454 | 0.657 | 591 | 2,435 | 563 | 3,589 | 1.49 | 44,007 | 10,984,956 | 0.657 |
| E, entry chunks shared by reads: 2-word entries | 10,974,454 | 0.657 | 591 | 80 | 563 | 1,234 | 0.51 | 127,990 | 10,993,664 | 0.658 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 10,027,189 | 0.601 | 2,709 | 0 | 563 | 3,272 | 1.36 | 48,270 | 44,384,256 | 2.656 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 10,827,285 | 0.649 | 591 | 2,430 | 563 | 3,584 | 1.49 | 44,068 | 10,837,787 | 0.649 |
| K2, entry chunks shared by reads | 10,827,285 | 0.649 | 591 | 71 | 563 | 1,225 | 0.51 | 128,930 | 10,846,208 | 0.649 |
| K, b′: TextRef alone, in sized chunks of each read's own | 10,323,448 | 0.618 | 591 | 2,419 | 563 | 3,573 | 1.48 | 44,204 | 10,333,950 | 0.618 |
| K, entry chunks shared by reads | 10,323,448 | 0.618 | 591 | 40 | 563 | 1,194 | 0.50 | 132,278 | 10,338,304 | 0.619 |

## next.js: 5,563 reads, one engine, every read live

Measured: 2,118 read word chunks (34,690,939 words written of 34,707,203), 1,160 string chunks, 3,278 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 34,689,014 | 1.000 | 2,117 | 0 | 1,160 | 3,277 | 0.59 | 111,252 | 34,690,819 | 1.000 |
| C: 2-word entries in the shared word chunks | 22,763,939 | 0.656 | 1,390 | 0 | 1,160 | 2,550 | 0.46 | 142,969 | 22,779,651 | 0.657 |
| E, b′: 2-word entries in sized chunks of each read's own | 22,763,939 | 0.656 | 1,257 | 5,555 | 1,160 | 7,972 | 1.43 | 45,731 | 22,774,633 | 0.657 |
| E, entry chunks shared by reads: 2-word entries | 22,763,939 | 0.656 | 1,257 | 133 | 1,160 | 2,550 | 0.46 | 142,969 | 22,779,651 | 0.657 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 20,724,360 | 0.597 | 6,028 | 0 | 1,160 | 7,188 | 1.29 | 50,719 | 98,768,643 | 2.847 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 22,504,920 | 0.649 | 1,257 | 5,554 | 1,160 | 7,971 | 1.43 | 45,737 | 22,515,614 | 0.649 |
| K2, entry chunks shared by reads | 22,504,920 | 0.649 | 1,257 | 117 | 1,160 | 2,534 | 0.46 | 143,872 | 22,517,507 | 0.649 |
| K, b′: TextRef alone, in sized chunks of each read's own | 21,676,912 | 0.625 | 1,257 | 5,550 | 1,160 | 7,967 | 1.43 | 45,760 | 21,687,606 | 0.625 |
| K, entry chunks shared by reads | 21,676,912 | 0.625 | 1,257 | 67 | 1,160 | 2,484 | 0.45 | 146,768 | 21,698,307 | 0.625 |

## matter.js+next.js: 7,973 reads, one engine, every read live

Measured: 3,138 read word chunks (51,387,520 words written of 51,418,883), 1,722 string chunks, 4,860 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 51,384,840 | 1.000 | 3,136 | 0 | 1,722 | 4,858 | 0.61 | 107,557 | 51,386,115 | 1.000 |
| C: 2-word entries in the shared word chunks | 33,738,393 | 0.657 | 2,059 | 0 | 1,722 | 3,781 | 0.47 | 138,194 | 33,740,547 | 0.657 |
| E, b′: 2-word entries in sized chunks of each read's own | 33,738,393 | 0.657 | 1,847 | 7,990 | 1,722 | 11,559 | 1.45 | 45,204 | 33,743,205 | 0.657 |
| E, entry chunks shared by reads: 2-word entries | 33,738,393 | 0.657 | 1,847 | 213 | 1,722 | 3,782 | 0.47 | 138,157 | 33,756,931 | 0.657 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 30,751,549 | 0.598 | 8,737 | 0 | 1,722 | 10,459 | 1.31 | 49,958 | 143,152,899 | 2.786 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 33,335,074 | 0.649 | 1,847 | 7,984 | 1,722 | 11,553 | 1.45 | 45,227 | 33,339,886 | 0.649 |
| K2, entry chunks shared by reads | 33,335,074 | 0.649 | 1,847 | 188 | 1,722 | 3,757 | 0.47 | 139,077 | 33,347,331 | 0.649 |
| K, b′: TextRef alone, in sized chunks of each read's own | 32,000,360 | 0.623 | 1,847 | 7,969 | 1,722 | 11,538 | 1.45 | 45,286 | 32,005,172 | 0.623 |
| K, entry chunks shared by reads | 32,000,360 | 0.623 | 1,847 | 107 | 1,722 | 3,676 | 0.46 | 142,141 | 32,020,227 | 0.623 |

## matter.js-halved: 2,410 reads, one engine, every read live

Measured: 282 read word chunks (6,339,811 words written of 6,763,200), 336 string chunks, 618 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 6,339,098 | 1.000 | 257 | 0 | 336 | 593 | 0.25 | 266,340 | 6,353,600 | 1.000 |
| C: 2-word entries in the shared word chunks | 5,796,524 | 0.914 | 223 | 0 | 336 | 559 | 0.23 | 282,539 | 5,796,544 | 0.912 |
| E, b′: 2-word entries in sized chunks of each read's own | 5,796,524 | 0.914 | 218 | 1,842 | 336 | 2,396 | 0.99 | 65,918 | 5,812,466 | 0.915 |
| E, entry chunks shared by reads: 2-word entries | 5,796,524 | 0.914 | 218 | 6 | 336 | 560 | 0.23 | 282,035 | 5,812,928 | 0.915 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 5,699,171 | 0.899 | 2,437 | 0 | 336 | 2,773 | 1.15 | 56,956 | 42,070,720 | 6.622 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 5,774,045 | 0.911 | 218 | 1,842 | 336 | 2,396 | 0.99 | 65,918 | 5,789,987 | 0.911 |
| K2, entry chunks shared by reads | 5,774,045 | 0.911 | 218 | 5 | 336 | 559 | 0.23 | 282,539 | 5,796,544 | 0.912 |
| K, b′: TextRef alone, in sized chunks of each read's own | 5,747,603 | 0.907 | 218 | 1,842 | 336 | 2,396 | 0.99 | 65,918 | 5,763,545 | 0.907 |
| K, entry chunks shared by reads | 5,747,603 | 0.907 | 218 | 3 | 336 | 557 | 0.23 | 283,554 | 5,763,776 | 0.907 |

## semmetree-ts: 2,763 reads, one engine, every read live

Measured: 6,403 read word chunks (104,852,594 words written of 104,906,752), 743 string chunks, 7,146 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 104,851,328 | 1.000 | 6,400 | 0 | 743 | 7,143 | 2.59 | 25,350 | 104,857,600 | 1.000 |
| C: 2-word entries in the shared word chunks | 67,178,703 | 0.641 | 4,101 | 0 | 743 | 4,844 | 1.75 | 37,381 | 67,190,784 | 0.641 |
| E, b′: 2-word entries in sized chunks of each read's own | 67,178,703 | 0.641 | 3,651 | 3,075 | 743 | 7,469 | 2.70 | 24,243 | 67,184,118 | 0.641 |
| E, entry chunks shared by reads: 2-word entries | 67,178,703 | 0.641 | 3,651 | 450 | 743 | 4,844 | 1.75 | 37,381 | 67,190,784 | 0.641 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 61,046,107 | 0.582 | 5,877 | 0 | 743 | 6,620 | 2.40 | 27,352 | 96,288,768 | 0.918 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 65,972,860 | 0.629 | 3,651 | 3,014 | 743 | 7,408 | 2.68 | 24,443 | 65,978,275 | 0.629 |
| K2, entry chunks shared by reads | 65,972,860 | 0.629 | 3,651 | 376 | 743 | 4,770 | 1.73 | 37,961 | 65,978,368 | 0.629 |
| K, b′: TextRef alone, in sized chunks of each read's own | 63,495,636 | 0.606 | 3,651 | 2,901 | 743 | 7,295 | 2.64 | 24,822 | 63,501,051 | 0.606 |
| K, entry chunks shared by reads | 63,495,636 | 0.606 | 3,651 | 225 | 743 | 4,619 | 1.67 | 39,202 | 63,504,384 | 0.606 |

## semmetree-rust: 178 reads, one engine, every read live

Measured: 2,723 read word chunks (44,549,639 words written of 44,613,632), 109 string chunks, 2,832 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 44,552,206 | 1.000 | 2,720 | 0 | 109 | 2,829 | 15.89 | 4,123 | 44,564,480 | 1.000 |
| C: 2-word entries in the shared word chunks | 28,822,756 | 0.647 | 1,760 | 0 | 109 | 1,869 | 10.50 | 6,241 | 28,835,840 | 0.647 |
| E, b′: 2-word entries in sized chunks of each read's own | 28,822,756 | 0.647 | 1,589 | 319 | 109 | 2,017 | 11.33 | 5,783 | 28,829,410 | 0.647 |
| E, entry chunks shared by reads: 2-word entries | 28,822,756 | 0.647 | 1,589 | 171 | 109 | 1,869 | 10.50 | 6,241 | 28,835,840 | 0.647 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 26,087,300 | 0.586 | 1,703 | 0 | 109 | 1,812 | 10.18 | 6,438 | 27,901,952 | 0.626 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 28,256,863 | 0.634 | 1,589 | 290 | 109 | 1,988 | 11.17 | 5,868 | 28,263,517 | 0.634 |
| K2, entry chunks shared by reads | 28,256,863 | 0.634 | 1,589 | 137 | 109 | 1,835 | 10.31 | 6,357 | 28,278,784 | 0.635 |
| K, b′: TextRef alone, in sized chunks of each read's own | 27,425,139 | 0.616 | 1,589 | 244 | 109 | 1,942 | 10.91 | 6,007 | 27,431,793 | 0.616 |
| K, entry chunks shared by reads | 27,425,139 | 0.616 | 1,589 | 86 | 109 | 1,784 | 10.02 | 6,539 | 27,443,200 | 0.616 |

## python-stdlib: 2,059 reads, one engine, every read live

Measured: 6,021 read word chunks (98,611,120 words written of 98,655,923), 1,132 string chunks, 7,153 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 98,609,113 | 1.000 | 6,019 | 0 | 1,132 | 7,151 | 3.47 | 18,870 | 98,623,155 | 1.000 |
| C: 2-word entries in the shared word chunks | 66,690,078 | 0.676 | 4,070 | 0 | 1,132 | 5,202 | 2.53 | 25,939 | 66,690,739 | 0.676 |
| E, b′: 2-word entries in sized chunks of each read's own | 66,690,078 | 0.676 | 3,640 | 2,163 | 1,132 | 6,935 | 3.37 | 19,457 | 66,690,659 | 0.676 |
| E, entry chunks shared by reads: 2-word entries | 66,690,078 | 0.676 | 3,640 | 430 | 1,132 | 5,202 | 2.53 | 25,939 | 66,690,739 | 0.676 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 60,765,682 | 0.616 | 5,043 | 0 | 1,132 | 6,175 | 3.00 | 21,852 | 82,632,371 | 0.838 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 64,564,610 | 0.655 | 3,640 | 2,096 | 1,132 | 6,868 | 3.34 | 19,647 | 64,565,191 | 0.655 |
| K2, entry chunks shared by reads | 64,564,610 | 0.655 | 3,640 | 301 | 1,132 | 5,073 | 2.46 | 26,599 | 64,577,203 | 0.655 |
| K, b′: TextRef alone, in sized chunks of each read's own | 63,167,558 | 0.641 | 3,640 | 2,062 | 1,132 | 6,834 | 3.32 | 19,745 | 63,168,139 | 0.641 |
| K, entry chunks shared by reads | 63,167,558 | 0.641 | 3,640 | 215 | 1,132 | 4,987 | 2.42 | 27,058 | 63,168,179 | 0.641 |

## cargo-registry: 18,470 reads, one engine, every read live

Measured: 39,195 read word chunks (645,928,062 words written of 646,691,066), 9,138 string chunks, 48,333 chunk numbers.

| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |
|---|---|---|---|---|---|---|---|---|---|---|
| A, today | 645,910,232 | 1.000 | 39,148 | 0 | 9,138 | 48,286 | 2.61 | 25,068 | 645,921,018 | 1.000 |
| C: 2-word entries in the shared word chunks | 430,995,164 | 0.667 | 26,030 | 0 | 9,138 | 35,168 | 1.90 | 34,419 | 430,995,706 | 0.667 |
| E, b′: 2-word entries in sized chunks of each read's own | 430,995,164 | 0.667 | 23,517 | 19,320 | 9,138 | 51,975 | 2.81 | 23,289 | 431,009,952 | 0.667 |
| E, entry chunks shared by reads: 2-word entries | 430,995,164 | 0.667 | 23,517 | 2,514 | 9,138 | 35,169 | 1.90 | 34,418 | 431,012,090 | 0.667 |
| E, b″: two-ended chunks of each read's own, 2-word entries | 391,006,740 | 0.605 | 35,979 | 0 | 9,138 | 45,117 | 2.44 | 26,829 | 594,000,122 | 0.920 |
| K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own | 421,063,013 | 0.652 | 23,517 | 19,042 | 9,138 | 51,697 | 2.80 | 23,414 | 421,077,801 | 0.652 |
| K2, entry chunks shared by reads | 421,063,013 | 0.652 | 23,517 | 1,908 | 9,138 | 34,563 | 1.87 | 35,021 | 421,083,386 | 0.652 |
| K, b′: TextRef alone, in sized chunks of each read's own | 410,401,545 | 0.635 | 23,517 | 18,776 | 9,138 | 51,431 | 2.78 | 23,535 | 410,416,333 | 0.635 |
| K, entry chunks shared by reads | 410,401,545 | 0.635 | 23,517 | 1,257 | 9,138 | 33,912 | 1.84 | 35,693 | 410,417,402 | 0.635 |

