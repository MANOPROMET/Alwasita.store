'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Layers,
  Plus,
  Trash2,
  Edit2,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  Upload,
  X,
  RotateCcw,
} from 'lucide-react';
import { resolveCategoryImageUrl } from '@/lib/appwrite/utils';

interface CategoryItem {
  $id: string;
  name: string;
  slug: string;
  imageFileId?: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // حالة نموذج الإضافة أو التعديل الموحد
  const [formMode, setFormMode] = useState<'add' | 'edit' | null>(null);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [removeCustomImage, setRemoveCustomImage] = useState(false);

  const previewUrlRef = useRef<string | null>(null);
  previewUrlRef.current = imagePreviewUrl;

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const clearSelectedFile = () => {
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImageFile(null);
    setImagePreviewUrl(null);
  };

  // تحميل الأقسام
  const loadCategories = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/categories');
      const data = await res.json();
      if (data.success && data.categories) {
        setCategories(data.categories);
      }
    } catch (err) {
      console.error('Error loading categories:', err);
      setErrorMsg('تعذر تحميل الأقسام من قاعدة البيانات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const openAddForm = () => {
    clearSelectedFile();
    setFormMode('add');
    setEditingCategory(null);
    setName('');
    setSlug('');
    setSlugTouched(false);
    setSortOrder(categories.length + 1);
    setIsActive(true);
    setRemoveCustomImage(false);
    setErrorMsg('');
  };

  const openEditForm = (cat: CategoryItem) => {
    clearSelectedFile();
    setFormMode('edit');
    setEditingCategory(cat);
    setName(cat.name || '');
    setSlug(cat.slug || '');
    setSlugTouched(true);
    setSortOrder(Number(cat.sortOrder) || 1);
    setIsActive(cat.isActive !== false);
    setRemoveCustomImage(false);
    setErrorMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeForm = () => {
    clearSelectedFile();
    setFormMode(null);
    setEditingCategory(null);
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setRemoveCustomImage(false);
    e.target.value = '';
  };

  // حفظ الإضافة أو التعديل
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('اسم القسم مطلوب');
      return;
    }

    setActionLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const formData = new FormData();
      if (formMode === 'edit' && editingCategory) {
        formData.append('id', editingCategory.$id);
      }
      formData.append('name', name.trim());
      if (slug.trim()) formData.append('slug', slug.trim());
      formData.append('sortOrder', String(sortOrder));
      formData.append('isActive', String(isActive));

      if (imageFile) {
        formData.append('image', imageFile);
      } else if (formMode === 'edit' && removeCustomImage) {
        formData.append('removeImage', 'true');
      }

      const res = await fetch('/api/admin/categories', {
        method: formMode === 'edit' ? 'PUT' : 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشلت عملية حفظ القسم');
      }

      setSuccessMsg(
        formMode === 'edit'
          ? `تم تحديث القسم "${name.trim()}" وصورته بنجاح!`
          : `تمت إضافة قسم "${name.trim()}" بنجاح!`
      );
      closeForm();
      await loadCategories();
    } catch (err: any) {
      setErrorMsg(err.message || 'حدث خطأ أثناء حفظ القسم');
    } finally {
      setActionLoading(false);
    }
  };

  // تبديل حالة التنشيط
  const handleToggleActive = async (cat: CategoryItem) => {
    try {
      setActionLoading(true);
      const res = await fetch('/api/admin/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: cat.$id,
          isActive: !cat.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await loadCategories();
    } catch (err: any) {
      setErrorMsg(err.message || 'فشل تحديث حالة القسم');
    } finally {
      setActionLoading(false);
    }
  };

  // حذف قسم
  const handleDeleteCategory = async (cat: CategoryItem) => {
    if (!confirm(`هل أنت متأكد من حذف قسم "${cat.name}"؟`)) return;

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/categories?id=${cat.$id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (editingCategory?.$id === cat.$id) {
        closeForm();
      }
      setSuccessMsg(`تم حذف قسم "${cat.name}" بنجاح`);
      await loadCategories();
    } catch (err: any) {
      setErrorMsg(err.message || 'فشل حذف القسم');
    } finally {
      setActionLoading(false);
    }
  };

  // تحديد صورة المعاينة داخل النموذج
  const resolvedExisting =
    formMode === 'edit' && editingCategory
      ? resolveCategoryImageUrl({
          ...editingCategory,
          imageFileId: removeCustomImage ? null : editingCategory.imageFileId,
        })
      : null;

  const activePreviewSrc = imagePreviewUrl || resolvedExisting?.src || null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* رأس الصفحة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200/80 pb-6">
        <div className="space-y-1">
          <Link
            href="/admin"
            className="text-xs font-bold text-primary-600 hover:underline flex items-center gap-1"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>لوحة التحكم الرئيسية</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900">
            الأقسام والتصنيفات
          </h1>
          <p className="text-xs sm:text-sm text-gray-500">
            إدارة فئات المتجر، تخصيص صور الأقسام، ترتيبها، وتفعيل ظهورها في الواجهة الرئيسية.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="px-5 py-3 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition shadow-sm text-xs sm:text-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة قسم جديد</span>
        </button>
      </div>

      {/* رسائل التنبيه */}
      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-600 text-xs sm:text-sm font-bold flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="text-red-400 hover:text-red-700 cursor-pointer">✕</button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-700 text-xs sm:text-sm font-bold flex items-center justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-500 hover:text-emerald-800 cursor-pointer">✕</button>
        </div>
      )}

      {/* نموذج إضافة أو تعديل القسم والصورة */}
      {formMode && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border-2 border-primary-500/50 shadow-md space-y-6 animate-fade-in">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-primary-600 flex items-center justify-center">
                {formMode === 'edit' ? <Edit2 className="w-4 h-4" /> : <Plus className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-lg font-black text-gray-900">
                  {formMode === 'edit'
                    ? `تعديل القسم وصورته: ${editingCategory?.name}`
                    : 'إضافة تصنيف / قسم جديد'}
                </h2>
                <p className="text-xs text-gray-500">
                  ارفع صورة واضحة للقسم لتظهر مباشرة في بطاقات «الأقسام الرئيسية» بالمتجر.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="text-gray-400 hover:text-gray-600 text-sm font-bold p-1 cursor-pointer"
            >
              إلغاء ✕
            </button>
          </div>

          <form onSubmit={handleSubmitForm} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* حقول البيانات */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-gray-700">اسم القسم بالعربية *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (formMode === 'add' && !slugTouched) {
                        setSlug(
                          val
                            .trim()
                            .toLowerCase()
                            .replace(/[\s_]+/g, '-')
                            .replace(/[^\w\u0600-\u06FF-]/g, '')
                        );
                      }
                    }}
                    placeholder="مثال: لابتوبات وكمبيوتر / الساعات الذكية"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700">المعرف اللطيف (Slug)</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="laptops"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700">ترتيب الظهور</label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-gray-700">حالة العرض</label>
                  <select
                    value={isActive ? 'true' : 'false'}
                    onChange={(e) => setIsActive(e.target.value === 'true')}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="true">نشط (يظهر في الواجهة فوراً)</option>
                    <option value="false">معطل مؤقتاً</option>
                  </select>
                </div>
              </div>

              {/* قسم رفع ومعاينة صورة القسم */}
              <div className="lg:col-span-5 space-y-3">
                <label className="text-xs font-bold text-gray-700 block">
                  صورة غلاف القسم (تظهر في بطاقة القسم بالرئيسية)
                </label>

                <div className="relative h-44 rounded-2xl overflow-hidden border-2 border-dashed border-gray-300 bg-gray-50 group">
                  {activePreviewSrc ? (
                    <>
                      <Image
                        src={activePreviewSrc}
                        alt={name || 'صورة القسم'}
                        fill
                        sizes="(max-width: 768px) 100vw, 40vw"
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                      <div className="absolute bottom-3 right-3 left-3 flex items-end justify-between gap-2 z-10">
                        <div>
                          <span className="inline-block text-[10px] font-black px-2 py-0.5 rounded-full bg-white/90 text-gray-900 mb-1">
                            {imagePreviewUrl
                              ? 'صورة جديدة جاهزة للرفع'
                              : resolvedExisting?.isCustom
                              ? 'صورة مخصصة محفوظة'
                              : 'صورة افتراضية حالياً'}
                          </span>
                          <div className="text-sm font-black text-white drop-shadow">
                            {name || 'اسم القسم'}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-1.5">
                      <ImageIcon className="w-8 h-8 text-primary-400" />
                      <p className="text-xs font-bold text-gray-700">لم يتم اختيار صورة بعد</p>
                      <p className="text-[11px] text-gray-400">
                        يمكنك اختيار صورة من الزر أدناه (JPG, PNG, WEBP)
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex-1 py-2.5 px-4 rounded-xl bg-purple-50 hover:bg-purple-100 text-primary-700 border border-purple-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{activePreviewSrc ? 'تغيير / رفع صورة جديدة' : 'اختيار صورة للقسم'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileChange}
                      className="hidden"
                    />
                  </label>

                  {imageFile && (
                    <button
                      type="button"
                      onClick={clearSelectedFile}
                      className="py-2.5 px-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs flex items-center gap-1 cursor-pointer transition"
                      title="إلغاء الصورة المختارة"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>إلغاء</span>
                    </button>
                  )}

                  {formMode === 'edit' &&
                    editingCategory?.imageFileId &&
                    !imageFile &&
                    !removeCustomImage && (
                      <button
                        type="button"
                        onClick={() => setRemoveCustomImage(true)}
                        className="py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1 cursor-pointer transition"
                        title="حذف الصورة المخصصة والعودة للصورة الافتراضية"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إزالة الصورة</span>
                      </button>
                    )}

                  {formMode === 'edit' && removeCustomImage && (
                    <button
                      type="button"
                      onClick={() => setRemoveCustomImage(false)}
                      className="py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs cursor-pointer transition"
                    >
                      تراجع عن الإزالة
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={closeForm}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{formMode === 'edit' ? 'حفظ التعديلات والصورة' : 'حفظ القسم وإضافته'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* جدول الأقسام الحالية */}
      <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
            <span className="text-xs font-bold text-gray-500">جاري جلب الأقسام من قاعدة البيانات...</span>
          </div>
        ) : categories.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200/70 text-xs font-black text-gray-500 uppercase">
                  <th className="py-4 px-6">القسم والصورة</th>
                  <th className="py-4 px-6">المعرّف (Slug)</th>
                  <th className="py-4 px-6 text-center">الترتيب</th>
                  <th className="py-4 px-6 text-center">المنتجات المرتبطة</th>
                  <th className="py-4 px-6 text-center">الحالة</th>
                  <th className="py-4 px-6 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm font-medium">
                {categories.map((cat) => {
                  const { src: thumbSrc, isCustom } = resolveCategoryImageUrl(cat);

                  return (
                    <tr key={cat.$id} className="hover:bg-purple-50/15 transition">
                      {/* صورة القسم واسمه */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3.5">
                          <div className="relative w-16 h-12 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0">
                            <Image
                              src={thumbSrc}
                              alt={cat.name}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-900">{cat.name}</span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  isCustom
                                    ? 'bg-purple-50 text-primary-700 border-purple-200'
                                    : 'bg-gray-100 text-gray-500 border-gray-200'
                                }`}
                              >
                                {isCustom ? 'صورة مخصصة' : 'افتراضية'}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-gray-400 mt-0.5">
                              ID: {cat.$id}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Slug */}
                      <td className="py-4 px-6 font-mono text-xs text-gray-600">
                        <span className="bg-gray-100 px-2.5 py-1 rounded-md">
                          {cat.slug}
                        </span>
                      </td>

                      {/* الترتيب */}
                      <td className="py-4 px-6 text-center font-bold text-gray-700">
                        {cat.sortOrder}
                      </td>

                      {/* عدد المنتجات */}
                      <td className="py-4 px-6 text-center">
                        <Link
                          href={`/admin/products?category=${cat.$id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-primary-700 hover:bg-primary-600 hover:text-white transition"
                          title="عرض منتجات هذا القسم"
                        >
                          <span>{cat.productCount ?? 0} منتج</span>
                        </Link>
                      </td>

                      {/* الحالة */}
                      <td className="py-4 px-6 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cat)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                            cat.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60 hover:bg-emerald-100'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                          title="اضغط لتبديل حالة التنشيط"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              cat.isActive ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                          />
                          <span>{cat.isActive ? 'نشط ومعروض' : 'موقف'}</span>
                        </button>
                      </td>

                      {/* الإجراءات: تعديل + تغيير الصورة / حذف */}
                      <td className="py-4 px-6 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(cat)}
                            className="px-3 py-2 rounded-xl bg-purple-50 text-primary-700 hover:bg-primary-600 hover:text-white transition cursor-pointer flex items-center gap-1.5 text-xs font-bold"
                            title="تعديل القسم وتغيير صورته"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>تعديل / صورة</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat)}
                            className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition cursor-pointer"
                            title="حذف القسم"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-16 text-center space-y-3">
            <Layers className="w-10 h-10 text-gray-400 mx-auto" />
            <h3 className="text-base font-bold text-gray-800">لا توجد أقسام مسجلة</h3>
            <p className="text-xs text-gray-500">اضغط على زر إضافة قسم لإنشاء أقسام وتصنيفات المتجر.</p>
          </div>
        )}
      </div>
    </div>
  );
}
