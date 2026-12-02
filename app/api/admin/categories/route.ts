import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { databases, storage } from '@/lib/appwrite/server';
import { listAllDocuments } from '@/lib/appwrite/api';
import { ID, Query } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import { optimizeImage } from '@/lib/imageOptimizer';

const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'al_wasita_store';
const BUCKET_ID = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || 'products';

function revalidateCategoryRoutes() {
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/admin/categories');
}

function generateCategorySlug(name: string, providedSlug?: string): string {
  if (providedSlug && providedSlug.trim()) {
    return providedSlug.trim();
  }
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
      .replace(/[^\w\u0600-\u06FF-]/g, '') || `category-${Date.now()}`
  );
}

async function uploadCategoryImage(file: File): Promise<string> {
  const rawBuffer = Buffer.from(await file.arrayBuffer());
  const optimized = await optimizeImage(rawBuffer, file.name || 'category.jpg', {
    maxWidth: 1200,
    maxHeight: 800,
    quality: 82,
    format: 'webp',
  });
  const inputFile = InputFile.fromBuffer(optimized.buffer, optimized.fileName);
  const uploadedFile = await storage.createFile(BUCKET_ID, ID.unique(), inputFile);
  return uploadedFile.$id;
}

async function deleteStorageFileSafe(fileId?: string | null) {
  const cleanId = fileId?.trim();
  if (!cleanId || cleanId.startsWith('/') || cleanId.startsWith('http')) {
    return;
  }
  try {
    await storage.deleteFile(BUCKET_ID, cleanId);
  } catch (err) {
    console.warn(`Could not delete category image file ${cleanId}:`, err);
  }
}

// 1. جلب كافة الفئات مع عدد المنتجات التابعة لها
export async function GET() {
  try {
    const [categories, products] = await Promise.all([
      listAllDocuments('categories', [Query.orderAsc('sortOrder')]),
      listAllDocuments('products'),
    ]);

    // احتساب عدد المنتجات في كل قسم
    const categoriesWithCount = categories.map((cat) => {
      const count = products.filter((p: any) => {
        const catField = p.categories || p.category;
        if (!catField) return false;
        if (typeof catField === 'string') return catField === cat.$id || catField === cat.slug;
        if (Array.isArray(catField)) {
          return catField.some((c: any) =>
            typeof c === 'string' ? c === cat.$id || c === cat.slug : c?.$id === cat.$id
          );
        }
        return catField?.$id === cat.$id;
      }).length;

      return {
        ...cat,
        productCount: count,
      };
    });

    return NextResponse.json({ success: true, categories: categoriesWithCount });
  } catch (error: any) {
    console.error('Error fetching categories:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء جلب الأقسام' },
      { status: 500 }
    );
  }
}

// 2. إنشاء فئة جديدة (يدعم JSON و FormData لرفع صورة القسم)
export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let name = '';
    let slug = '';
    let sortOrder = 1;
    let isActive = true;
    let imageFileId = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      name = (formData.get('name') as string) || '';
      slug = (formData.get('slug') as string) || '';
      sortOrder = Number(formData.get('sortOrder')) || 1;
      isActive = formData.get('isActive') !== 'false';

      const file = formData.get('image') as File | null;
      if (file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0) {
        imageFileId = await uploadCategoryImage(file);
      } else if (formData.has('imageFileId')) {
        imageFileId = ((formData.get('imageFileId') as string) || '').trim();
      }
    } else {
      const body = await request.json();
      name = body.name || '';
      slug = body.slug || '';
      sortOrder = Number(body.sortOrder) || 1;
      isActive = body.isActive !== false;
      imageFileId = (body.imageFileId || '').trim();
    }

    if (!name.trim()) {
      return NextResponse.json({ error: 'اسم القسم مطلوب' }, { status: 400 });
    }

    const payload: Record<string, any> = {
      name: name.trim(),
      slug: generateCategorySlug(name, slug),
      sortOrder,
      isActive,
    };

    if (imageFileId) {
      payload.imageFileId = imageFileId;
    }

    const newDoc = await databases.createDocument(
      DATABASE_ID,
      'categories',
      ID.unique(),
      payload
    );

    revalidateCategoryRoutes();
    return NextResponse.json({ success: true, category: newDoc });
  } catch (error: any) {
    console.error('Error creating category:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء إنشاء القسم' },
      { status: 500 }
    );
  }
}

// 3. تعديل فئة موجودة (يدعم JSON و FormData لتغيير أو حذف صورة القسم)
export async function PUT(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let id = '';
    const updatePayload: Record<string, any> = {};
    let uploadedFile: File | null = null;
    let shouldRemoveImage = false;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      id = (formData.get('id') as string) || '';

      if (formData.has('name')) {
        const n = ((formData.get('name') as string) || '').trim();
        if (!n) {
          return NextResponse.json({ error: 'اسم القسم مطلوب' }, { status: 400 });
        }
        updatePayload.name = n;
      }
      if (formData.has('slug')) {
        const s = ((formData.get('slug') as string) || '').trim();
        if (s) updatePayload.slug = s;
      }
      if (formData.has('sortOrder')) {
        updatePayload.sortOrder = Number(formData.get('sortOrder')) || 1;
      }
      if (formData.has('isActive')) {
        updatePayload.isActive = formData.get('isActive') !== 'false';
      }

      shouldRemoveImage = formData.get('removeImage') === 'true';
      const file = formData.get('image') as File | null;
      if (file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0) {
        uploadedFile = file;
      }
    } else {
      const body = await request.json();
      id = body.id || '';
      if (body.name !== undefined) {
        const n = String(body.name).trim();
        if (!n) {
          return NextResponse.json({ error: 'اسم القسم مطلوب' }, { status: 400 });
        }
        updatePayload.name = n;
      }
      if (body.slug !== undefined && String(body.slug).trim()) {
        updatePayload.slug = String(body.slug).trim();
      }
      if (body.sortOrder !== undefined) updatePayload.sortOrder = Number(body.sortOrder);
      if (body.isActive !== undefined) updatePayload.isActive = Boolean(body.isActive);
      if (body.removeImage) shouldRemoveImage = true;
    }

    if (!id) {
      return NextResponse.json({ error: 'معرف القسم مطلوب' }, { status: 400 });
    }

    // في حال رفع صورة جديدة أو طلب حذف الصورة: نجلب المستند القديم لحذف الملف القديم من التخزين بأمان
    let oldImageFileId: string | null = null;
    if (uploadedFile || shouldRemoveImage) {
      try {
        const currentDoc = await databases.getDocument(DATABASE_ID, 'categories', id);
        oldImageFileId = (currentDoc as any)?.imageFileId || null;
      } catch {
        // ignore if doc check fails
      }
    }

    if (uploadedFile) {
      updatePayload.imageFileId = await uploadCategoryImage(uploadedFile);
    } else if (shouldRemoveImage) {
      updatePayload.imageFileId = null;
    }

    const updated = await databases.updateDocument(
      DATABASE_ID,
      'categories',
      id,
      updatePayload
    );

    // حذف الصورة القديمة من Storage بعد نجاح التحديث
    if (oldImageFileId && (uploadedFile || shouldRemoveImage)) {
      await deleteStorageFileSafe(oldImageFileId);
    }

    revalidateCategoryRoutes();
    return NextResponse.json({ success: true, category: updated });
  } catch (error: any) {
    console.error('Error updating category:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء تحديث القسم' },
      { status: 500 }
    );
  }
}

// 4. حذف فئة مع صورتها من التخزين إن وجدت
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'معرف القسم مطلوب' }, { status: 400 });
    }

    try {
      const catDoc = await databases.getDocument(DATABASE_ID, 'categories', id);
      await deleteStorageFileSafe((catDoc as any)?.imageFileId);
    } catch {
      // ignore if missing
    }

    await databases.deleteDocument(DATABASE_ID, 'categories', id);

    revalidateCategoryRoutes();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting category:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء حذف القسم' },
      { status: 500 }
    );
  }
}
