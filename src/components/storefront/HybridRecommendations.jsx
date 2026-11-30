"use client";

import Image from "next/image";
import { isOptimizableImageUrl } from "@/lib/imageHosts.mjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RelatedProductsSkeleton } from "@/components/ui/skeletons";

export default function HybridRecommendations({ productId, limit = 8 }) {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecommendations() {
      setIsLoading(true);

      try {
        const response = await fetch(
          `/api/recommendations/hybrid/${encodeURIComponent(productId)}?limit=${limit}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal
          }
        );
        const result = await response.json();

        if (!response.ok || !result.ok) {
          throw new Error(result.message || "Unable to load recommendations.");
        }

        setProducts(Array.isArray(result.data) ? result.data : []);
      } catch (error) {
        if (error?.name !== "AbortError") {
          setProducts([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    if (productId) {
      loadRecommendations();
    } else {
      setProducts([]);
      setIsLoading(false);
    }

    return () => controller.abort();
  }, [limit, productId]);

  if (isLoading) {
    return <RelatedProductsSkeleton />;
  }

  if (!products.length) {
    return null;
  }

  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-slate-900">Recommended for You</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {products.map((product) => (
          <Link
            key={product.id}
            href={`/products/${product.slug}`}
            className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-[0_14px_34px_rgba(15,23,42,0.05)] transition hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.09)]"
          >
            <div className="relative h-44 overflow-hidden bg-slate-100">
              <Image
                src={product.image}
                unoptimized={!isOptimizableImageUrl(product.image)}
                alt={product.name}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 25vw"
                className="object-cover transition duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <div className="flex flex-1 flex-col p-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-brand-blue">
                  {product.category}
                </span>
                {product.voltages?.map((voltage) => (
                  <span
                    key={voltage}
                    className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700"
                  >
                    {voltage}
                  </span>
                ))}
              </div>
              <div className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-slate-900 transition-colors group-hover:text-brand-blue">
                {product.name}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {(product.recommendationReasons || []).map((reason) => (
                  <span
                    key={reason}
                    className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700"
                  >
                    {reason}
                  </span>
                ))}
              </div>
              <div className="mt-auto pt-4 text-lg font-bold tracking-tight text-brand-blue">
                ${Number(product.price).toFixed(2)}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
