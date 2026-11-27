'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import {
  Image as ImageIcon,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Star,
  GripVertical,
} from 'lucide-react';

export type ManagedProductImage =
  | {
      kind: 'existing';
      id: string;
      fileId: string;
      url: string;
      colorName: string;
    }
  | {
      kind: 'new';
      id: string;
      file: File;
      previewUrl: string;
      colorName: string;
    };

interface ProductImagesManagerProps {
  images: ManagedProductImage[];
  onChange: React.Dispatch<React.SetStateAction<ManagedProductImage[]>>;
  availableColors: string[];
  onFilesSelected: (files: FileList) => void | Promise<void>;
  onRemoveExisting?: (docId: string) => void;
  deletedCount?: number;
  productName?: string;
  title?: string;
  subtitle?: string;
}

export default function ProductImagesManager({
  images,
  onChange,
  availableColors,
  onFilesSelected,
  onRemoveExisting,
  deletedCount = 0,
  productName = '',
  title = 'صور المنتج وتخصيص الألوان والترتيب',
  subtitle = 'يمكنك ترتيب الصور بالسحب والإفلات أو عبر الأسهم، تعيين الصورة الرئيسية، وربط كل صورة بلونها المخصص',
}: ProductImagesManagerProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // تنظيف روابط المعاينة المؤقتة عند إغلاق الصفحة فقط لمنع كسر المعاينات أثناء التعديل
  const imagesRef = useRef<ManagedProductImage[]>(images);
  imagesRef.current = images;
  useEffect(() => {
    return () => {
      imagesRef.current.forEach((item) => {
        if (item.kind === 'new' && item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  const getDropdownOptions = (currentColorName?: string) => {
    const trimmed = (currentColorName || '').trim();
    if (trimmed && !availableColors.includes(trimmed)) {
      return [...availableColors, trimmed];
    }
    return availableColors;
  };

  const moveImage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= images.length || fromIndex === toIndex) return;
    onChange((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const updateColor = (id: string, colorName: string) => {
    onChange((prev) =>
      prev.map((img) => (img.id === id ? { ...img, colorName } : img))
    );
  };

  const removeImage = (item: ManagedProductImage) => {
    if (item.kind === 'new' && item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
    onChange((prev) => prev.filter((img) => img.id !== item.id));
    if (item.kind === 'existing' && onRemoveExisting) {
      onRemoveExisting(item.id);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await onFilesSelected(files);
    e.target.value = '';
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-xs space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-5 h-5 text-primary-600 shrink-0" />
          <div>
            <h2 className="text-lg font-black text-gray-900">{title}</h2>
            <p className="text-xs text-gray-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {deletedCount > 0 && (
            <span className="text-xs text-rose-600 font-bold bg-rose-50 px-2.5 py-1 rounded-full border border-rose-100">
              سيتم حذف {deletedCount} صورة عند الحفظ
            </span>
          )}
          {images.length > 0 && (
            <span className="text-xs font-black text-gray-600 bg-gray-100 px-3 py-1 rounded-full">
              إجمالي الصور: {images.length}
            </span>
          )}
        </div>
      </div>

      {/* منطقة رفع الصور */}
      <div className="border-2 border-dashed border-gray-200 hover:border-primary-400 bg-gray-50/50 hover:bg-purple-50/20 rounded-2xl p-6 text-center transition cursor-pointer relative">
        <input
          type="file"
          multiple
          accept="image/*"
          onChange={handleFileInputChange}
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        />
        <div className="space-y-1.5 pointer-events-none">
          <ImageIcon className="w-7 h-7 text-primary-500 mx-auto" />
          <div className="text-sm font-bold text-gray-800">
            اضغط هنا أو اسحب الصور لرفعها
          </div>
          <div className="text-xs text-gray-400">
            تدعم PNG, JPG, WEBP وسيقوم النظام بضغطها تلقائياً لتسريع التحميل
          </div>
        </div>
      </div>

      {/* شبكة الصور الموحدة والقابلة لإعادة الترتيب */}
      {images.length === 0 ? (
        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 text-center text-xs text-gray-500">
          لا توجد صور مضافة حالياً. يمكنك رفع صور من المربع أعلاه.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="font-bold text-gray-700">
              ترتيب الظهور للمستخدم (الصورة رقم 1 هي الصورة الرئيسية):
            </span>
            <span className="hidden sm:inline text-[11px] text-gray-400">
              اسحب البطاقة لإعادة الترتيب أو استخدم أزرار الأسهم
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {images.map((item, index) => {
              const options = getDropdownOptions(item.colorName);
              const imgSrc = item.kind === 'existing' ? item.url : item.previewUrl;
              const isFirst = index === 0;
              const isLast = index === images.length - 1;
              const isDragging = draggedIndex === index;
              const isDragOver = dragOverIndex === index && draggedIndex !== index;

              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggedIndex(index)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIndex !== index) setDragOverIndex(index);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === index) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedIndex !== null) {
                      moveImage(draggedIndex, index);
                    }
                    setDraggedIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDraggedIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`relative rounded-2xl p-3 space-y-2.5 shadow-xs transition border select-none ${
                    item.kind === 'new'
                      ? 'bg-emerald-50/30 border-emerald-200'
                      : 'bg-gray-50 border-gray-200 hover:border-primary-200'
                  } ${isDragging ? 'opacity-50 scale-95' : ''} ${
                    isDragOver ? 'ring-2 ring-primary-500 border-primary-500 scale-[1.02]' : ''
                  }`}
                >
                  {/* شريط الرأس: الترتيب + مقبض السحب */}
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black ${
                          isFirst
                            ? 'bg-primary-600 text-white shadow-xs'
                            : 'bg-white text-gray-700 border border-gray-200'
                        }`}
                      >
                        {index + 1}
                      </span>
                      {isFirst && (
                        <span className="bg-primary-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                          الرئيسية
                        </span>
                      )}
                      {item.kind === 'new' && (
                        <span className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                          جديدة
                        </span>
                      )}
                    </div>

                    <span
                      className="text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing p-1"
                      title="اسحب لإعادة الترتيب"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                  </div>

                  {/* معاينة الصورة */}
                  <div className="relative w-full h-36 bg-white rounded-xl overflow-hidden border border-gray-100">
                    <Image
                      src={imgSrc}
                      alt={productName || `صورة المنتج ${index + 1}`}
                      fill
                      sizes="(max-width: 768px) 100vw, 25vw"
                      className="object-contain p-2 pointer-events-none"
                    />
                  </div>

                  {/* أزرار إعادة الترتيب (تقديم / تعيين كرئيسية / تأخير) */}
                  {images.length > 1 && (
                    <div className="flex items-center justify-between gap-1.5 bg-white p-1 rounded-xl border border-gray-200/80">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => moveImage(index, index - 1)}
                        className="flex-1 py-1 px-1.5 rounded-lg text-[11px] font-bold text-gray-700 hover:bg-purple-50 hover:text-primary-700 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed flex items-center justify-center gap-0.5 transition cursor-pointer"
                        title="تقديم خطوة للأمام"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                        <span>تقديم</span>
                      </button>

                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => moveImage(index, 0)}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          isFirst
                            ? 'bg-amber-50 text-amber-500 cursor-default'
                            : 'text-gray-500 hover:bg-amber-50 hover:text-amber-600'
                        }`}
                        title={isFirst ? 'هذه هي الصورة الرئيسية' : 'تعيين كصورة رئيسية (الأولى)'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFirst ? 'fill-amber-400' : ''}`} />
                      </button>

                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => moveImage(index, index + 1)}
                        className="flex-1 py-1 px-1.5 rounded-lg text-[11px] font-bold text-gray-700 hover:bg-purple-50 hover:text-primary-700 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed flex items-center justify-center gap-0.5 transition cursor-pointer"
                        title="تأخير خطوة للخلف"
                      >
                        <span>تأخير</span>
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* اختيار اللون المرتبط */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-600 block">خاصة باللون:</label>
                    <select
                      value={item.colorName}
                      onChange={(e) => updateColor(item.id, e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-800 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    >
                      <option value="">جميع الألوان (عامة)</option>
                      {options.map((c, i) => (
                        <option key={i} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* زر الحذف */}
                  <button
                    type="button"
                    onClick={() => removeImage(item)}
                    className="w-full py-1.5 text-xs font-bold text-red-600 bg-red-50/70 hover:bg-red-100 text-center rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer border border-red-200/50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{item.kind === 'new' ? 'إلغاء الصورة' : 'حذف الصورة'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
