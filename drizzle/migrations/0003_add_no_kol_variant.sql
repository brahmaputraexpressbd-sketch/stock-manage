ALTER TABLE public.products ADD COLUMN price_no_kol NUMERIC(12,2);
ALTER TABLE public.products ADD COLUMN stock_no_kol INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD CONSTRAINT products_price_no_kol_nonneg CHECK (price_no_kol IS NULL OR price_no_kol >= 0);
ALTER TABLE public.products ADD CONSTRAINT products_stock_no_kol_nonneg CHECK (stock_no_kol >= 0);
COMMENT ON COLUMN public.products.price IS 'Price of the with-kol (কোল সহ) version';
COMMENT ON COLUMN public.products.stock IS 'Stock of the with-kol (কোল সহ) version';
COMMENT ON COLUMN public.products.price_no_kol IS 'Price of the without-kol (কোল ছাড়া) version';
COMMENT ON COLUMN public.products.stock_no_kol IS 'Stock of the without-kol (কোল ছাড়া) version';