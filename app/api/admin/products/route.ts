import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { databases, storage } from '@/lib/appwrite/server';
import { ID, Query } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import { getProducts } from '@/lib/appwrite/api';
import { optimizeImage } from '@/lib/imageOptimizer';

const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'al_wasita_store';
const BUCKET_ID = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || 'products';

function revalidateProductRoutes(productId?: string) {
  revalidatePath('/admin/products');
  revalidatePath('/products');
  revalidatePath('/');
  revalidatePath('/offers');
  if (productId) {
    revalidatePath(`/products/${productId}`);
    revalidatePath(`/admin/products/edit/${productId}`);
  }
}

// 0. جلب كافة المنتجات للأدمن مع أسعارها وصورها
export async function GET() {
  try {
    const products = await getProducts({ includeInactive: true });
    return NextResponse.json({ success: true, products });
  } catch (error: any) {
    console.error('API Error fetching products:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء جلب المنتجات' },
      { status: 500 }
    );
  }
}

// 1. إضافة منتج جديد
export async function POST(request: Request) {
  try {
    const formData = await request.formData();

    const name = (formData.get('name') as string) || '';
    const description = (formData.get('description') as string) || '';
    const categoryId = (formData.get('categoryId') as string) || '';
    const isActive = formData.get('isActive') === 'true';
    const isFeatured = formData.get('isFeatured') === 'true';
    const isOffer = formData.get('isOffer') === 'true';
    const isOutOfStock = formData.get('isOutOfStock') === 'true';
    const compareAtPriceRaw = formData.get('compareAtPrice') as string;
    const compareAtPrice = compareAtPriceRaw ? parseFloat(compareAtPriceRaw) : undefined;

    const condition = (formData.get('condition') as string) || 'new';
    const conditionLabel = (formData.get('conditionLabel') as string) || (condition === 'used' ? 'مستخدم' : 'جديد');

    const variantsRaw = (formData.get('variants') as string) || '[]';
    const colorsRaw = (formData.get('colors') as string) || '[]';
    const imageColorsRaw = (formData.get('imageColors') as string) || '[]';
    const keySpecsRaw = (formData.get('keySpecs') as string) || '[]';

    const variants = JSON.parse(variantsRaw);
    const colors: string[] = JSON.parse(colorsRaw);
    const imageColors: string[] = JSON.parse(imageColorsRaw);

    if (!name.trim()) {
      return NextResponse.json({ error: 'اسم المنتج مطلوب' }, { status: 400 });
    }

    const productId = ID.unique();
    const generatedSlug =
      name
        .trim()
        .toLowerCase()
        .replace(/[\s_]+/g, '-')
        .replace(/[^\w\u0600-\u06FF-]/g, '') || `product-${productId}`;

    // 1. ضغط ورفع صور المنتج بالتوازي عبر Server SDK
    const files = formData.getAll('images') as File[];
    const uploadedFileIds = await Promise.all(
      files.map(async (file, i) => {
        if (file && typeof file === 'object' && 'arrayBuffer' in file) {
          const rawBuffer = Buffer.from(await file.arrayBuffer());
          const optimized = await optimizeImage(rawBuffer, file.name || `image-${i}.jpg`, {
            maxWidth: 1200,
            maxHeight: 1200,
            quality: 80,
            format: 'webp',
          });
          const inputFile = InputFile.fromBuffer(optimized.buffer, optimized.fileName);
          const uploadedFile = await storage.createFile(BUCKET_ID, ID.unique(), inputFile);
          return uploadedFile.$id;
        }
        return null;
      })
    ).then((ids) => ids.filter((id): id is string => Boolean(id)));

    // 2. إنشاء مستند المنتج الأساسي
    const productPayload: any = {
      name: name.trim(),
      slug: generatedSlug,
      description: description.trim(),
      keySpecs: keySpecsRaw,
      isActive: Boolean(isActive),
      isFeatured: Boolean(isFeatured),
      isOffer: Boolean(isOffer),
      isOutOfStock: Boolean(isOutOfStock),
      condition: condition === 'used' ? 'used' : 'new',
      conditionLabel: conditionLabel.trim() || (condition === 'used' ? 'مستخدم' : 'جديد'),
      hidePrice: false,
      sortOrder: 0,
      viewsCount: 0,
    };

    if (compareAtPrice && compareAtPrice > 0) {
      productPayload.compareAtPrice = compareAtPrice;
    }

    if (categoryId) {
      productPayload.categories = categoryId;
    }

    await databases.createDocument(DATABASE_ID, 'products', productId, productPayload);

    // 3. إنشاء الألوان بالتوازي وحفظ خريطة بالـ IDs الخاصة بها
    const colorNameToDocId: Record<string, string> = {};
    const validColors = colors
      .map((c, i) => ({ name: c.trim(), sortOrder: i }))
      .filter((c) => c.name);

    if (validColors.length > 0) {
      const createdColors = await Promise.all(
        validColors.map(({ name: cName, sortOrder }) =>
          databases.createDocument(DATABASE_ID, 'product_colors', ID.unique(), {
            products: productId,
            name: cName,
            isAvailable: true,
            sortOrder,
          })
        )
      );
      createdColors.forEach((doc) => {
        colorNameToDocId[doc.name] = doc.$id;
      });
    }

    // 4. إنشاء النسخ وسجلات الصور بالتوازي التام
    const validVariants = (variants || []).filter((v: any) => v && v.price);

    const createVariantsPromise = Promise.all(
      validVariants.map((v: any, i: number) => {
        const memVal = (v.storage || '').trim();
        const ramVal = (v.ram || '').trim();
        let varName = '';
        if (memVal && ramVal) {
          varName = `${memVal} / ${ramVal}`;
        } else if (memVal) {
          varName = memVal;
        } else if (ramVal) {
          varName = ramVal;
        } else {
          const cleanName = (v.name || '').replace(/[\s\/]/g, '').trim();
          varName = cleanName && cleanName !== 'افتراضي' ? v.name.trim() : 'نسخة أساسية';
        }

        return databases.createDocument(DATABASE_ID, 'product_variants', ID.unique(), {
          products: productId,
          name: varName,
          memory: memVal,
          ram: ramVal,
          price: parseFloat(v.price) || 0,
          isAvailable: true,
          sortOrder: i,
        });
      })
    );

    const createImagesPromise = Promise.all(
      uploadedFileIds.map((fileId, i) => {
        const assocColorName = imageColors[i];
        const assocColorDocId = assocColorName ? colorNameToDocId[assocColorName] : undefined;

        const imgPayload: any = {
          products: productId,
          fileId,
          sortOrder: i,
        };
        if (assocColorDocId) {
          imgPayload.color = assocColorDocId;
        }

        return databases.createDocument(DATABASE_ID, 'product_images', ID.unique(), imgPayload);
      })
    );

    await Promise.all([createVariantsPromise, createImagesPromise]);

    revalidateProductRoutes(productId);
    return NextResponse.json({ success: true, productId });
  } catch (error: any) {
    console.error('API Error creating product:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء حفظ المنتج' },
      { status: 500 }
    );
  }
}

// 2. تعديل منتج قائم
export async function PUT(request: Request) {
  try {
    const formData = await request.formData();
    const productId = formData.get('id') as string;

    if (!productId) {
      return NextResponse.json({ error: 'معرف المنتج مطلوب' }, { status: 400 });
    }

    const name = (formData.get('name') as string) || '';
    const description = (formData.get('description') as string) || '';
    const categoryId = (formData.get('categoryId') as string) || '';
    const isActive = formData.get('isActive') === 'true';
    const isFeatured = formData.has('isFeatured') ? formData.get('isFeatured') === 'true' : undefined;
    const isOffer = formData.has('isOffer') ? formData.get('isOffer') === 'true' : undefined;
    const isOutOfStock = formData.has('isOutOfStock') ? formData.get('isOutOfStock') === 'true' : undefined;
    const compareAtPriceRaw = formData.get('compareAtPrice') as string;
    const compareAtPrice = compareAtPriceRaw ? parseFloat(compareAtPriceRaw) : undefined;

    const condition = formData.get('condition') as string;
    const conditionLabel = formData.get('conditionLabel') as string;

    const variantsRaw = (formData.get('variants') as string) || '[]';
    const colorsRaw = (formData.get('colors') as string) || '[]';
    const imageColorsRaw = (formData.get('imageColors') as string) || '[]';
    const imageSortOrdersRaw = (formData.get('imageSortOrders') as string) || '[]';
    const deletedImageIdsRaw = (formData.get('deletedImageIds') as string) || '[]';
    const existingImagesDataRaw = (formData.get('existingImagesData') as string) || '[]';

    const variants = JSON.parse(variantsRaw);
    const colors: string[] = JSON.parse(colorsRaw);
    const imageColors: string[] = JSON.parse(imageColorsRaw);
    const imageSortOrders: number[] = JSON.parse(imageSortOrdersRaw);
    const deletedImageIds: string[] = JSON.parse(deletedImageIdsRaw);
    const existingImagesData: Array<{ id: string; colorName?: string; sortOrder?: number }> =
      JSON.parse(existingImagesDataRaw);
    const keySpecsRaw = formData.get('keySpecs') as string;

    if (!name.trim()) {
      return NextResponse.json({ error: 'اسم المنتج مطلوب' }, { status: 400 });
    }

    // 1. تحديث مستند المنتج الأساسي
    const productPayload: any = {
      name: name.trim(),
      description: description.trim(),
      isActive: Boolean(isActive),
    };

    if (keySpecsRaw !== undefined && keySpecsRaw !== null) {
      productPayload.keySpecs = keySpecsRaw;
    }

    if (condition) productPayload.condition = condition === 'used' ? 'used' : 'new';
    if (conditionLabel !== undefined && conditionLabel !== null) {
      productPayload.conditionLabel = conditionLabel.trim() || (productPayload.condition === 'used' ? 'مستخدم' : 'جديد');
    }

    if (isFeatured !== undefined) productPayload.isFeatured = Boolean(isFeatured);
    if (isOffer !== undefined) productPayload.isOffer = Boolean(isOffer);
    if (isOutOfStock !== undefined) productPayload.isOutOfStock = Boolean(isOutOfStock);
    if (compareAtPrice !== undefined) {
      productPayload.compareAtPrice = compareAtPrice;
    }

    if (categoryId) {
      productPayload.categories = categoryId;
    }

    await databases.updateDocument(DATABASE_ID, 'products', productId, productPayload);

    // 2. مزامنة الألوان بأمان (الحفاظ على معرفات الألوان القائمة لمنع حذف الصور المرتبطة بها)
    const colorNameToDocId: Record<string, string> = {};
    const existingColorsRes = await databases.listDocuments(DATABASE_ID, 'product_colors', [
      Query.equal('products', productId),
      Query.limit(100),
    ]);
    const existingColors = existingColorsRes.documents;

    if (formData.has('colors')) {
      const seenNames = new Set<string>();
      const validColors = (colors || [])
        .map((c) => (c || '').trim())
        .filter((name) => {
          if (!name || seenNames.has(name)) return false;
          seenNames.add(name);
          return true;
        })
        .map((name, i) => ({ name, sortOrder: i }));

      const existingByName = new Map<string, any>();
      existingColors.forEach((doc) => {
        if (!existingByName.has(doc.name)) {
          existingByName.set(doc.name, doc);
        }
      });

      const retainedColorIds = new Set<string>();
      const colorsToCreate: Array<{ name: string; sortOrder: number }> = [];
      const colorsToUpdate: Array<{ id: string; sortOrder: number }> = [];

      for (const item of validColors) {
        const existingDoc = existingByName.get(item.name);
        if (existingDoc) {
          colorNameToDocId[item.name] = existingDoc.$id;
          retainedColorIds.add(existingDoc.$id);
          if (existingDoc.sortOrder !== item.sortOrder) {
            colorsToUpdate.push({ id: existingDoc.$id, sortOrder: item.sortOrder });
          }
        } else {
          colorsToCreate.push(item);
        }
      }

      const removedColorDocs = existingColors.filter((doc) => !retainedColorIds.has(doc.$id));

      // فك ارتباط أي صور بالألوان المحذوفة قبل حذف مستند اللون
      if (removedColorDocs.length > 0) {
        const removedColorIdSet = new Set(removedColorDocs.map((d) => d.$id));
        const currentImagesRes = await databases.listDocuments(DATABASE_ID, 'product_images', [
          Query.equal('products', productId),
          Query.limit(100),
        ]);
        await Promise.all(
          currentImagesRes.documents.map(async (imgDoc: any) => {
            const imgColorId =
              typeof imgDoc.color === 'string' ? imgDoc.color : imgDoc.color?.$id;
            if (imgColorId && removedColorIdSet.has(imgColorId)) {
              try {
                await databases.updateDocument(DATABASE_ID, 'product_images', imgDoc.$id, {
                  color: null,
                });
              } catch (unlinkErr) {
                console.warn(`Could not unlink color from image ${imgDoc.$id}:`, unlinkErr);
              }
            }
          })
        );
      }

      await Promise.all([
        ...colorsToUpdate.map((u) =>
          databases.updateDocument(DATABASE_ID, 'product_colors', u.id, {
            sortOrder: u.sortOrder,
          })
        ),
        ...removedColorDocs.map((c) =>
          databases.deleteDocument(DATABASE_ID, 'product_colors', c.$id)
        ),
        ...colorsToCreate.map(async ({ name: cName, sortOrder }) => {
          const created = await databases.createDocument(DATABASE_ID, 'product_colors', ID.unique(), {
            products: productId,
            name: cName,
            isAvailable: true,
            sortOrder,
          });
          colorNameToDocId[created.name] = created.$id;
        }),
      ]);
    } else {
      // في حال لم يتم إرسال مصفوفة ألوان جديدة، نجلب الألوان الحالية لنحافظ على ربط الصور
      existingColors.forEach((doc) => {
        colorNameToDocId[doc.name] = doc.$id;
      });
    }

    // 3. حذف الصور المحددة للحذف (من التخزين وقاعدة البيانات)
    if (deletedImageIds && deletedImageIds.length > 0) {
      await Promise.all(
        deletedImageIds.map(async (imgDocId) => {
          try {
            const imgDoc = await databases.getDocument(DATABASE_ID, 'product_images', imgDocId);
            if (imgDoc && imgDoc.fileId) {
              try {
                await storage.deleteFile(BUCKET_ID, imgDoc.fileId);
              } catch (storageErr) {
                console.warn(`Could not delete storage file ${imgDoc.fileId}:`, storageErr);
              }
            }
            await databases.deleteDocument(DATABASE_ID, 'product_images', imgDocId);
          } catch (docErr) {
            console.warn(`Could not delete product_images doc ${imgDocId}:`, docErr);
          }
        })
      );
    }

    // 4. تحديث الصور الحالية (ربط الألوان والترتيب)
    if (existingImagesData && existingImagesData.length > 0) {
      const deletedSet = new Set(deletedImageIds);
      await Promise.all(
        existingImagesData.map(async (item) => {
          if (deletedSet.has(item.id)) return;
          try {
            const patchPayload: Record<string, any> = {};
            if (item.sortOrder !== undefined) {
              patchPayload.sortOrder = item.sortOrder;
            }
            const assocColorName = item.colorName?.trim();
            const assocColorDocId = assocColorName ? colorNameToDocId[assocColorName] : undefined;
            patchPayload.color = assocColorDocId || null;

            await databases.updateDocument(DATABASE_ID, 'product_images', item.id, patchPayload);
          } catch (updateErr) {
            console.warn(`Could not update product_images doc ${item.id}:`, updateErr);
          }
        })
      );
    }

    // 5. تحديث النسخ بالتوازي (إذا تم إرسالها)
    let variantsPromise = Promise.resolve();
    if (variants && variants.length > 0) {
      const existingVars = await databases.listDocuments(DATABASE_ID, 'product_variants', [
        Query.equal('products', productId),
        Query.limit(100),
      ]);
      await Promise.all(
        existingVars.documents.map((v) =>
          databases.deleteDocument(DATABASE_ID, 'product_variants', v.$id)
        )
      );

      const validVariants = variants.filter((v: any) => v && v.price);
      variantsPromise = Promise.all(
        validVariants.map((v: any, i: number) => {
          const memVal = (v.storage || '').trim();
          const ramVal = (v.ram || '').trim();
          let varName = '';
          if (memVal && ramVal) {
            varName = `${memVal} / ${ramVal}`;
          } else if (memVal) {
            varName = memVal;
          } else if (ramVal) {
            varName = ramVal;
          } else {
            const cleanName = (v.name || '').replace(/[\s\/]/g, '').trim();
            varName = cleanName && cleanName !== 'افتراضي' ? v.name.trim() : 'نسخة أساسية';
          }

          return databases.createDocument(DATABASE_ID, 'product_variants', ID.unique(), {
            products: productId,
            name: varName,
            memory: memVal,
            ram: ramVal,
            price: parseFloat(v.price) || 0,
            isAvailable: true,
            sortOrder: i,
          });
        })
      ).then(() => {});
    }

    // 6. ضغط ورفع أي صور جديدة مرفقة وربط ألوانها بالتوازي
    const files = formData.getAll('images') as File[];
    const imagesPromise = (async () => {
      if (files && files.length > 0) {
        const baseSortOrder = existingImagesData ? existingImagesData.length : 0;
        const uploadedImages = await Promise.all(
          files.map(async (file, i) => {
            if (file && typeof file === 'object' && 'arrayBuffer' in file) {
              const rawBuffer = Buffer.from(await file.arrayBuffer());
              const optimized = await optimizeImage(rawBuffer, file.name || `image-${i}.jpg`, {
                maxWidth: 1200,
                maxHeight: 1200,
                quality: 80,
                format: 'webp',
              });
              const inputFile = InputFile.fromBuffer(optimized.buffer, optimized.fileName);
              const uploadedFile = await storage.createFile(BUCKET_ID, ID.unique(), inputFile);
              return { fileId: uploadedFile.$id, index: i };
            }
            return null;
          })
        );

        const validUploads = uploadedImages.filter(
          (item): item is { fileId: string; index: number } => Boolean(item)
        );

        await Promise.all(
          validUploads.map(({ fileId, index }) => {
            const assocColorName = imageColors[index]?.trim();
            const assocColorDocId = assocColorName ? colorNameToDocId[assocColorName] : undefined;

            const explicitSortOrder = imageSortOrders[index];
            const imgPayload: any = {
              products: productId,
              fileId,
              sortOrder:
                typeof explicitSortOrder === 'number' && !isNaN(explicitSortOrder)
                  ? explicitSortOrder
                  : baseSortOrder + index,
            };
            if (assocColorDocId) {
              imgPayload.color = assocColorDocId;
            }

            return databases.createDocument(DATABASE_ID, 'product_images', ID.unique(), imgPayload);
          })
        );
      }
    })();

    await Promise.all([variantsPromise, imagesPromise]);

    revalidateProductRoutes(productId);
    return NextResponse.json({ success: true, productId });
  } catch (error: any) {
    console.error('API Error updating product:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء تعديل المنتج' },
      { status: 500 }
    );
  }
}

// 3. تبديل سريع لحالة منتج (الأكثر طلباً، العروض، النشاط)
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, isFeatured, isOffer, isActive, isOutOfStock } = body;

    if (!id) {
      return NextResponse.json({ error: 'معرف المنتج مطلوب' }, { status: 400 });
    }

    const payload: any = {};
    if (isFeatured !== undefined) payload.isFeatured = Boolean(isFeatured);
    if (isOffer !== undefined) payload.isOffer = Boolean(isOffer);
    if (isActive !== undefined) payload.isActive = Boolean(isActive);
    if (isOutOfStock !== undefined) payload.isOutOfStock = Boolean(isOutOfStock);

    const updated = await databases.updateDocument(DATABASE_ID, 'products', id, payload);
    revalidateProductRoutes(id);
    return NextResponse.json({ success: true, product: updated });
  } catch (error: any) {
    console.error('API Error patching product:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء تحديث حالة المنتج' },
      { status: 500 }
    );
  }
}

// 4. حذف المنتج مع متعلقاته
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('id');

    if (!productId) {
      return NextResponse.json({ error: 'معرف المنتج مطلوب' }, { status: 400 });
    }

    // أ) حذف الصور المرتبطة وملفاتها من التخزين أولاً
    const imgs = await databases.listDocuments(DATABASE_ID, 'product_images', [
      Query.equal('products', productId),
      Query.limit(100),
    ]);
    await Promise.all(
      imgs.documents.map(async (img) => {
        if (img.fileId) {
          try {
            await storage.deleteFile(BUCKET_ID, img.fileId);
          } catch (storageErr) {
            console.warn(`Could not delete storage file ${img.fileId}:`, storageErr);
          }
        }
        await databases.deleteDocument(DATABASE_ID, 'product_images', img.$id);
      })
    );

    // ب) حذف النسخ المرتبطة
    const vars = await databases.listDocuments(DATABASE_ID, 'product_variants', [
      Query.equal('products', productId),
      Query.limit(100),
    ]);
    await Promise.all(
      vars.documents.map((v) => databases.deleteDocument(DATABASE_ID, 'product_variants', v.$id))
    );

    // ج) حذف الألوان المرتبطة
    const cols = await databases.listDocuments(DATABASE_ID, 'product_colors', [
      Query.equal('products', productId),
      Query.limit(100),
    ]);
    await Promise.all(
      cols.documents.map((c) => databases.deleteDocument(DATABASE_ID, 'product_colors', c.$id))
    );

    // د) حذف مستند المنتج نفسه
    await databases.deleteDocument(DATABASE_ID, 'products', productId);

    revalidateProductRoutes(productId);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('API Error deleting product:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء حذف المنتج' },
      { status: 500 }
    );
  }
}
