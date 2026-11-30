import { notFound } from "next/navigation";
import Image from "next/image";
import { isOptimizableImageUrl } from "@/lib/imageHosts.mjs";
import Link from "next/link";
import HybridRecommendations from "@/components/storefront/HybridRecommendations";
import ProductPurchasePanel from "@/components/storefront/ProductPurchasePanel";
import StorefrontShell from "@/components/storefront/StorefrontShell";
import {
  getStorefrontProductBySlug,
  listProductSlugs
} from "@/services/productService";

export const revalidate = 60;

// Required for ISR on a dynamic segment: without generateStaticParams, Next.js
// treats this route as fully dynamic (revalidate alone has no effect). Returning
// every slug here pre-renders each product page at build time and keeps them
// cached/revalidated afterward; a slug added later still generates on-demand.
export async function generateStaticParams() {
  const products = await listProductSlugs();
  return products.map(({ slug }) => ({ slug }));
}

function buildGallery(product) {
  return [product.image, ...(product.images || [])].filter(Boolean);
}

function categoryHref(categoryName) {
  return `/products?category=${String(categoryName || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getStorefrontProductBySlug(slug);
  if (!product) {
    return { title: "Product Not Found | RobotIoKit" };
  }
  return {
    title: `${product.name} | RobotIoKit`,
    description: product.description
  };
}

export default async function ProductDetailPage({ params }) {
  const { slug } = await params;
  const product = await getStorefrontProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const gallery = buildGallery(product);

  return (
    <StorefrontShell>
      <div className="storefront-container py-6 sm:py-8">
        <nav className="mb-6 text-xs text-slate-500 sm:text-sm">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-blue">
                Home
              </Link>
            </li>
            <li>/</li>
            <li>
              <Link href="/products" className="hover:text-brand-blue">
                Products
              </Link>
            </li>
            <li>/</li>
            <li>
              <Link href={categoryHref(product.category)} className="hover:text-brand-blue">
                {product.category}
              </Link>
            </li>
            <li>/</li>
            <li className="font-medium text-slate-800">{product.name}</li>
          </ol>
        </nav>

        <section className="grid gap-8 lg:grid-cols-[1fr,0.95fr]">
          <div>
            <div className="relative h-[22rem] overflow-hidden rounded-[18px] border border-slate-200 bg-slate-50 shadow-[0_14px_34px_rgba(15,23,42,0.05)] sm:h-[30rem]">
              <Image
                src={product.image}
                unoptimized={!isOptimizableImageUrl(product.image)}
                alt={product.name}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                className="object-cover"
              />
            </div>
            {gallery.length > 1 ? (
              <div className="mt-4 grid grid-cols-4 gap-3">
                {gallery.map((image, index) => (
                  <div
                    key={`${image}-${index}`}
                    className="relative h-16 overflow-hidden rounded-xl border border-slate-200 shadow-[0_8px_20px_rgba(15,23,42,0.05)] sm:h-20"
                  >
                    <Image src={image} unoptimized={!isOptimizableImageUrl(image)} alt={`${product.name} thumbnail ${index + 1}`} fill sizes="120px" className="object-cover" />
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pt-1">
            <div className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-[11px] font-medium text-brand-blue">
              {product.category}
            </div>

            <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              {product.name}
            </h1>
            <div className="mt-4 text-4xl font-bold tracking-tight text-brand-blue sm:text-5xl">
              ${product.price.toFixed(2)}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
              <span className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
                In Stock ({product.stock} units)
              </span>
              {product.voltage ? (
                <span className="rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-700">
                  Voltage: {product.voltage}
                </span>
              ) : null}
              <span className="rounded-full bg-fuchsia-50 px-3 py-1 font-medium text-fuchsia-700">
                Protocol: {product.specifications.find((spec) => spec.label.toLowerCase().includes("connectivity") || spec.label.toLowerCase().includes("interface"))?.value || "USB / UART"}
              </span>
              <span className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
                Connectivity: {product.sku ? "USB Type-B" : "Project Ready"}
              </span>
            </div>

            <p className="mt-6 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
              {product.overview}
            </p>

            <ProductPurchasePanel product={product} />
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-[16px] border border-slate-200 bg-white shadow-[0_14px_34px_rgba(15,23,42,0.05)]">
          <div className="border-b border-slate-200 px-5 py-4 text-lg font-semibold text-slate-900">
            Technical Specifications
          </div>
          <div className="divide-y divide-slate-200">
            {product.specifications.map((spec) => (
              <div key={spec.label} className="grid gap-2 px-5 py-4 text-sm sm:grid-cols-[240px,1fr]">
                <div className="text-slate-500">{spec.label}</div>
                <div className="font-medium text-slate-900">{spec.value}</div>
              </div>
            ))}
          </div>
        </section>

        <HybridRecommendations productId={product.id} />
      </div>
    </StorefrontShell>
  );
}
