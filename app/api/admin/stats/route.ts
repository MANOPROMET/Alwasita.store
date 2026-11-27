import { NextResponse } from 'next/server';
import { listAllDocuments } from '@/lib/appwrite/api';
import { Query } from 'node-appwrite';

export async function GET() {
  try {
    const [products, categories, orders, banners] = await Promise.all([
      listAllDocuments('products'),
      listAllDocuments('categories'),
      listAllDocuments('orders', [Query.orderDesc('$createdAt')]),
      listAllDocuments('banners'),
    ]);

    const activeProducts = products.filter((p: any) => p.isActive).length;
    const pendingOrders = orders.filter((o: any) => o.status === 'pending').length;
    const confirmedOrders = orders.filter((o: any) => o.status === 'confirmed').length;
    const deliveredOrders = orders.filter((o: any) => o.status === 'delivered').length;

    const totalRevenue = orders.reduce(
      (sum: number, o: any) => sum + (Number(o.totalAmount) || 0),
      0
    );

    return NextResponse.json({
      success: true,
      stats: {
        totalProducts: products.length,
        activeProducts,
        totalCategories: categories.length,
        totalOrders: orders.length,
        pendingOrders,
        confirmedOrders,
        deliveredOrders,
        totalRevenue,
        totalBanners: banners.length,
        recentOrders: orders.slice(0, 5),
      },
    });
  } catch (error: any) {
    console.error('Error fetching admin stats:', error);
    return NextResponse.json(
      { error: error.message || 'حدث خطأ أثناء جلب إحصائيات لوحة التحكم' },
      { status: 500 }
    );
  }
}
