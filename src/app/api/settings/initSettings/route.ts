import { NextRequest, NextResponse } from 'next/server';
import { updateSettingsWithDefaults } from '@/actions/init-settings';
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";


// 增加超时时间到最大值
export const maxDuration = 60; // Vercel Hobby 允许的最大时间是 60 秒
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    // 安全：该接口会写库（补齐默认设置、写入默认图片二进制），
    // 必须鉴权。它由登录成功后的前端代码调用，此时会话 Cookie 已下发。
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 调用初始化设置的服务器操作
    await updateSettingsWithDefaults();

    return NextResponse.json({ 
      message: 'Settings initialized successfully',
      status: 'success' 
    }, { status: 200 });
  } catch (error) {
    console.error('Settings initialization failed:', error);
    
    return NextResponse.json({ 
      message: 'Settings initialization failed',
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
