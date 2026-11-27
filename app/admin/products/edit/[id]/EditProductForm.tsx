'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Tag,
  Palette,
  Layers,
  PackageX,
  PlusCircle,
  Trash2,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { getProductImageUrl } from '@/lib/appwrite/utils';
import { Category, Product } from '@/types';
import KeySpecsEditor, { SpecItem } from '../../components/KeySpecsEditor';
import ProductImagesManager, { ManagedProductImage } from '../../components/ProductImagesManager';

interface EditProductFormProps {
  initialProduct: Product;
  categories: Category[];
}

export default function EditProductForm({
  initialProduct,
  categories,
}: EditProductFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // استخراج فئة المنتج
  const rawCat = (initialProduct as any).category || (initialProduct as any).categories;
  const currentCatId = typeof rawCat === 'string' ? rawCat : rawCat?.$id || '';

  const [name, setName] = useState(initialProduct.name || '');
  const [description, setDescription] = useState(initialProduct.description || '');
  const [categoryId, setCategoryId] = useState(currentCatId);
  const [isActive, setIsActive] = useState(initialProduct.isActive !== false);
  const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct.isFeatured));
  const [isOffer, setIsOffer] = useState(Boolean(initialProduct.isOffer));
  const [isOutOfStock, setIsOutOfStock] = useState(Boolean(initialProduct.isOutOfStock));
  const [compareAtPrice, setCompareAtPrice] = useState(
    initialProduct.compareAtPrice ? String(initialProduct.compareAtPrice) : ''
  );
  const [condition, setCondition] = useState<'new' | 'used'>(
    (initialProduct.condition as 'new' | 'used') || 'new'
  );
  const [conditionLabel, setConditionLabel] = useState(
    initialProduct.conditionLabel || (initialProduct.condition === 'used' ? 'مستخدم' : 'جديد')
  );

  // استخراج المواصفات الأساسية المخصصة الأولية
  let initialParsedSpecs: SpecItem[] = [];
  if (initialProduct.keySpecs) {
    try {
      const parsed =
        typeof initialProduct.keySpecs === 'string'
          ? JSON.parse(initialProduct.keySpecs)
          : initialProduct.keySpecs;
      if (Array.isArray(parsed)) {
        initialParsedSpecs = parsed.filter(
          (item: any) => item && typeof item === 'object' && item.label
        );
      }
    } catch {
      initialParsedSpecs = [];
    }
  }

  const [keySpecs, setKeySpecs] = useState<SpecItem[]>(initialParsedSpecs);

  // النسخ والأسعار
  const initialVariants =
    initialProduct.variants && initialProduct.variants.length > 0
      ? initialProduct.variants.map((v) => ({
          storage: v.memory || '',
          ram: v.ram || '',
          price: String(v.price || ''),
        }))
      : [{ storage: '128GB', ram: '8GB', price: String(initialProduct.price || '') }];

  const [variants, setVariants] = useState(initialVariants);

  // الألوان
  const initialColors =
    initialProduct.colors && initialProduct.colors.length > 0
      ? initialProduct.colors.map((c) => c.name)
      : ['افتراضي'];

  const [colors, setColors] = useState(initialColors);

  // استخراج الألوان الصالحة المتاحة للاختيار في صور المنتج
  const availableColors = useMemo(() => {
    return Array.from(new Set(colors.map((c) => c.trim()).filter(Boolean)));
  }, [colors]);

  // معرض الصور الموحد (الحالية + الجديدة) قابل لإعادة الترتيب
  const [galleryImages, setGalleryImages] = useState<ManagedProductImage[]>(() => {
    const rawImages = initialProduct.images || [];
    const prodColors = initialProduct.colors || [];
    return rawImages.map((img) => {
      let cName = '';
      if (img.color) {
        if (typeof img.color === 'object' && (img.color as any).name) {
          cName = (img.color as any).name;
        } else if (typeof img.color === 'string') {
          const found = prodColors.find((c) => c.$id === img.color || c.name === img.color);
          cName = found ? found.name : img.color;
        }
      }
      return {
        kind: 'existing',
        id: img.$id,
        fileId: img.fileId,
        url: getProductImageUrl(img.fileId),
        colorName: cName,
      };
    });
  });

  // معرّفات الصور الحالية التي قرر الأدمن حذفها
  const [deletedImageIds, setDeletedImageIds] = useState<string[]>([]);

  const handleRemoveExistingImage = (idToRemove: string) => {
    setDeletedImageIds((prev) => (prev.includes(idToRemove) ? prev : [...prev, idToRemove]));
  };

  const handleNewImagesSelected = (files: FileList) => {
    const filesArray = Array.from(files);
    const newItems: ManagedProductImage[] = filesArray.map((file) => ({
      kind: 'new',
      id: `new_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      colorName: availableColors[0] || '',
    }));

    setGalleryImages((prev) => [...prev, ...newItems]);
  };

  // إدارة النسخ
  const addVariant = () => {
    setVariants([...variants, { storage: '256GB', ram: '8GB', price: '' }]);
  };

  const removeVariant = (index: number) => {
    setVariants(variants.filter((_, i) => i !== index));
  };

  // إدارة الألوان
  const addColor = () => setColors([...colors, '']);
  const removeColor = (index: number) => {
    setColors(colors.filter((_, i) => i !== index));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('اسم المنتج مطلوب.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const formData = new FormData();
      formData.append('id', initialProduct.$id);
      formData.append('name', name);
      formData.append('description', description);
      formData.append('categoryId', categoryId);
      formData.append('isActive', String(isActive));
      formData.append('isFeatured', String(isFeatured));
      formData.append('isOffer', String(isOffer));
      formData.append('isOutOfStock', String(isOutOfStock));
      formData.append('condition', condition);
      formData.append('conditionLabel', conditionLabel);
      if (compareAtPrice) formData.append('compareAtPrice', compareAtPrice);

      formData.append('variants', JSON.stringify(variants));
      formData.append('colors', JSON.stringify(colors.filter((c) => c.trim())));

      // 1. معرّفات الصور المحذوفة
      formData.append('deletedImageIds', JSON.stringify(deletedImageIds));

      // 2. بيانات الصور الحالية (لتحديث الألوان وترتيب العرض الفعلي من القائمة الموحدة)
      const existingImagesPayload = galleryImages
        .map((img, index) => ({ img, index }))
        .filter(
          (
            entry
          ): entry is { img: Extract<ManagedProductImage, { kind: 'existing' }>; index: number } =>
            entry.img.kind === 'existing'
        )
        .map(({ img, index }) => ({
          id: img.id,
          colorName: img.colorName,
          sortOrder: index,
        }));
      formData.append('existingImagesData', JSON.stringify(existingImagesPayload));

      // 3. إضافة الصور الجديدة وألوانها ومواضع ترتيبها
      const newImageEntries = galleryImages
        .map((img, index) => ({ img, index }))
        .filter(
          (
            entry
          ): entry is { img: Extract<ManagedProductImage, { kind: 'new' }>; index: number } =>
            entry.img.kind === 'new'
        );

      newImageEntries.forEach(({ img }) => {
        formData.append('images', img.file);
      });
      formData.append(
        'imageColors',
        JSON.stringify(newImageEntries.map(({ img }) => img.colorName))
      );
      formData.append(
        'imageSortOrders',
        JSON.stringify(newImageEntries.map(({ index }) => index))
      );

      const validKeySpecs = keySpecs.filter((s) => s.label.trim() && s.value.trim());
      formData.append('keySpecs', JSON.stringify(validKeySpecs));

      const res = await fetch('/api/admin/products', {
        method: 'PUT',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'حدث خطأ أثناء تعديل المنتج');
      }

      router.push('/admin/products');
      router.refresh();
    } catch (err: any) {
      console.error('Error updating product:', err);
      setErrorMsg(`حدث خطأ: ${err.message || 'تعذر التحديث'}`);
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* رسالة الخطأ */}
      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-600 text-sm font-bold text-center">
          {errorMsg}
        </div>
      )}

      {/* 1. المعلومات الأساسية */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-xs space-y-6">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-4">
          <Tag className="w-5 h-5 text-primary-600" />
          <h2 className="text-lg font-black text-gray-900">المعلومات الأساسية</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2 sm:col-span-2">
            <label className="text-xs font-bold text-gray-700">اسم المنتج *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700">القسم / التصنيف</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">بدون قسم</option>
              {categories.map((cat) => (
                <option key={cat.$id} value={cat.$id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700">حالة العرض</label>
            <select
              value={isActive ? 'true' : 'false'}
              onChange={(e) => setIsActive(e.target.value === 'true')}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="true">نشط ومعروض للعملاء</option>
              <option value="false">مخفي عن العرض</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700">السعر قبل الخصم (ر.س) - اختياري</label>
            <input
              type="number"
              step="any"
              value={compareAtPrice}
              onChange={(e) => setCompareAtPrice(e.target.value)}
              placeholder="مثال: 3200"
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* تبويبات التمييز في الأكثر طلباً والعروض */}
          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-purple-50/50 rounded-2xl border border-purple-100">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="editIsFeatured"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
              />
              <label htmlFor="editIsFeatured" className="text-xs space-y-0.5 cursor-pointer">
                <span className="font-black text-gray-900 block">تمييز في تبويب "الأكثر طلباً"</span>
                <span className="text-gray-500 block">يظهر المنتج في التبويب الأول بالصفحة الرئيسية.</span>
              </label>
            </div>

            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="editIsOffer"
                checked={isOffer}
                onChange={(e) => setIsOffer(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
              />
              <label htmlFor="editIsOffer" className="text-xs space-y-0.5 cursor-pointer">
                <span className="font-black text-gray-900 block">إدراج في "قسم وصفحة العروض" 🔥</span>
                <span className="text-gray-500 block">يظهر المنتج في تبويب العروض بالرئيسية وصفحة /offers.</span>
              </label>
            </div>
          </div>

          {/* حالة توفر المنتج بالمخزون: نفدت الكمية */}
          <div className={`sm:col-span-2 p-4 rounded-2xl border transition ${
            isOutOfStock
              ? 'bg-rose-50/70 border-rose-300'
              : 'bg-gray-50/80 border-gray-200'
          }`}>
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="editIsOutOfStock"
                checked={isOutOfStock}
                onChange={(e) => setIsOutOfStock(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
              />
              <label htmlFor="editIsOutOfStock" className="text-xs space-y-1 cursor-pointer">
                <span className="font-black text-rose-700 flex items-center gap-1.5 text-sm">
                  <PackageX className="w-4 h-4" />
                  <span>نفدت الكمية (المنتج غير متوفر للطلب حالياً)</span>
                </span>
                <span className="text-gray-600 block leading-relaxed">
                  عند تفعيل هذا الخيار: يبقى المنتج معروضاً في المتجر ويتمكن العملاء من استعراض صوره ومواصفاته بالكامل، لكن تتعطل أزرار الإضافة إلى السلة وإتمام الطلب وتظهر شارة "نفدت الكمية" الاحترافية عليه لمنع الشراء.
                </span>
              </label>
            </div>
          </div>

          {/* حالة المنتج: جديد أم مستخدم مع تخصيص المسمى */}
            <div className="sm:col-span-2 p-5 bg-gradient-to-br from-gray-50 to-purple-50/30 rounded-2xl border border-gray-200/80 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-gray-900">حالة المنتج (جديد / مستخدم)</h3>
                  <p className="text-xs text-gray-500">اختر نوع الحالة الأساسي وخصص التسمية التي ستظهر للعميل في المتجر</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-black border ${
                  condition === 'new' 
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {conditionLabel || (condition === 'new' ? 'جديد' : 'مستخدم')}
                </span>
              </div>

              {/* أزرار اختيار الحالة الأساسية */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCondition('new');
                    if (!conditionLabel || conditionLabel.includes('مستخدم')) {
                      setConditionLabel('جديد');
                    }
                  }}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer font-bold text-xs sm:text-sm flex items-center justify-center gap-2 ${
                    condition === 'new'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
                  }`}
                >
                  <span>✨ منتج جديد (New)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCondition('used');
                    if (!conditionLabel || conditionLabel === 'جديد' || conditionLabel.includes('جديد')) {
                      setConditionLabel('مستخدم أمريكي');
                    }
                  }}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer font-bold text-xs sm:text-sm flex items-center justify-center gap-2 ${
                    condition === 'used'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-amber-300'
                  }`}
                >
                  <span>🔄 منتج مستخدم (Used)</span>
                </button>
              </div>

              {/* مقترحات وتخصيص نص الحالة */}
              <div className="space-y-2 pt-2 border-t border-gray-200/60">
                <label className="text-xs font-bold text-gray-700 block">
                  نص الحالة المعروض للعميل:
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {(condition === 'new'
                    ? ['جديد', 'جديد وكالة', 'جديد بالكرتون', 'جديد متبرشم']
                    : ['مستخدم أمريكي', 'مستخدم محلي', 'مستخدم كرت نظيف', 'مستخدم بحالة الوكالة', 'مجدد (Refurbished)']
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setConditionLabel(preset)}
                      className={`text-xs px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                        conditionLabel === preset
                          ? 'bg-purple-900 text-white border-purple-900 font-bold'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={conditionLabel}
                  onChange={(e) => setConditionLabel(e.target.value)}
                  placeholder="أو اكتب مسمى مخصص هنا..."
                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>

          <div className="space-y-2 sm:col-span-2">
            <label className="text-xs font-bold text-gray-700">الوصف الشامل للمنتج</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            />
          </div>
        </div>
      </div>

      {/* 2. المواصفات الأساسية والسمات السريعة للمنتج حسب القسم */}
      <KeySpecsEditor
        categoryId={categoryId}
        categories={categories}
        specs={keySpecs}
        onChange={setKeySpecs}
      />

      {/* 3. الألوان */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-xs space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-black text-gray-900">الألوان المتاحة</h2>
          </div>
          <button
            type="button"
            onClick={addColor}
            className="text-xs font-bold text-primary-600 hover:bg-purple-50 px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة لون</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {colors.map((color, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="text"
                value={color}
                onChange={(e) => {
                  const newColors = [...colors];
                  newColors[index] = e.target.value;
                  setColors(newColors);
                }}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              {colors.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeColor(index)}
                  className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 3. الصور وتخصيص الألوان وإعادة الترتيب */}
      <ProductImagesManager
        images={galleryImages}
        onChange={setGalleryImages}
        availableColors={availableColors}
        onFilesSelected={handleNewImagesSelected}
        onRemoveExisting={handleRemoveExistingImage}
        deletedCount={deletedImageIds.length}
        productName={name}
      />

      {/* 4. النسخ والأسعار */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-xs space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-black text-gray-900">
              خيارات المنتج والأسعار (Variants)
            </h2>
          </div>
          <button
            type="button"
            onClick={addVariant}
            className="text-xs font-bold text-primary-600 hover:bg-purple-50 px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة خيار</span>
          </button>
        </div>

        <div className="space-y-4">
          {variants.map((variant, index) => (
            <div
              key={index}
              className="p-4 bg-gray-50 border border-gray-200 rounded-2xl grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
            >
              <div>
                <label className="text-xs font-bold text-gray-600">الذاكرة / السعة</label>
                <input
                  type="text"
                  value={variant.storage}
                  onChange={(e) => {
                    const newV = [...variants];
                    newV[index].storage = e.target.value;
                    setVariants(newV);
                  }}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-600">الرام (RAM)</label>
                <input
                  type="text"
                  value={variant.ram}
                  onChange={(e) => {
                    const newV = [...variants];
                    newV[index].ram = e.target.value;
                    setVariants(newV);
                  }}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="w-full">
                  <label className="text-xs font-bold text-gray-600">السعر (ر.س - ريال سعودي) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={variant.price}
                    onChange={(e) => {
                      const newV = [...variants];
                      newV[index].price = e.target.value;
                      setVariants(newV);
                    }}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
                {variants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeVariant(index)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition mb-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* زر الحفظ */}
      <div className="flex justify-end pt-4">
        <button
          type="submit"
          disabled={loading}
          className="px-8 py-4 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-2xl flex items-center gap-3 transition shadow-md disabled:opacity-50 text-base cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>جاري حفظ التعديلات...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5" />
              <span>حفظ التعديلات للمنتج</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
