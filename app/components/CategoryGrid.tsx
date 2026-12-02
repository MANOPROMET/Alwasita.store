'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Category } from '@/types';
import { resolveCategoryImageUrl } from '@/lib/appwrite/utils';

interface CategoryGridProps {
  categories: Category[];
}

export default function CategoryGrid({ categories }: CategoryGridProps) {
  if (!categories || categories.length === 0) return null;

  return (
    <section className="space-y-4">
      {/* عنوان مكتوب فيه الأقسام الرئيسية ومعه خط بارز */}
      <div className="border-b border-gray-200/80 pb-3">
        <h3 className="text-xl sm:text-2xl font-black text-[var(--color-primary)] tracking-tight">
          الأقسام الرئيسية
        </h3>
      </div>

      {/* شبكة الأقسام مع الصور المخصصة أو الافتراضية */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {categories.map((cat) => {
          const { src: image } = resolveCategoryImageUrl(cat);

          return (
            <Link
              key={cat.$id}
              href={`/products?category=${cat.slug || cat.$id}`}
              className="group relative h-36 sm:h-44 overflow-hidden rounded-3xl border border-zinc-800/80 bg-zinc-950 p-5 flex flex-col justify-end transition-all duration-300 hover:border-[var(--color-primary)] hover:shadow-lg transform hover:-translate-y-1"
            >
              {/* صورة القسم كخلفية */}
              <div className="absolute inset-0 z-0">
                <Image
                  src={image}
                  alt={cat.name}
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                />
                {/* طبقة حماية لونية خفيفة لتوضيح اسم القسم */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent transition-opacity duration-300 group-hover:opacity-90" />
              </div>

              {/* اسم القسم فقط في الأسفل بخط عريض واضح بدون كلمة قسم */}
              <div className="relative z-10">
                <h4 className="text-base sm:text-lg md:text-xl font-black text-white drop-shadow-md group-hover:text-purple-300 transition-colors">
                  {cat.name}
                </h4>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
