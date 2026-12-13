"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminHeader } from "@/components/admin/header";

import { useSettingImages } from "@/hooks/useSettingImages";
import { updateSettingImage } from "@/actions/update-setting-image";
import { notifySettingsUpdated } from "@/hooks/use-settings";
import {
  FOLDER_COLOR_PRESETS,
  CUSTOM_THEME_KEY,
  DEFAULT_THEME_KEY,
  isValidHex,
} from "@/lib/folder-colors";

import { Skeleton } from "@/components/ui/skeleton";

import FooterSettingsCard from "./FooterSettingsCard";
import SocialMediaCard from "./SocialMediaCard";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { useRouter } from "next/navigation";



export default function BasicSettingsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"basicInfo" |"statistics" | "footerSettings" | "socialMedia" | "featureSettings">("basicInfo");
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState({
    websiteName: "",
    logoUrl: "",
    faviconUrl: "",
    githubUrl: "",
    twitterUrl: "",
    discordUrl: "",
    weixinUrl: "",
    weiboUrl: "",
    bilibiliUrl: "",
    zhihuUrl: "",
    youtubeUrl: "",
    linkedinUrl: "",
    copyrightText: "",
    contactEmail: "",
    googleAnalyticsId: "",
    clarityId: "",
    showSearchPath: "true",
    folderDepthControl: "false",
    folderMaxDepth: "3",
    showCommunityLinks: "true",
    // 12-10：侧边栏默认形态与书签夹全站配色（feature 组，无需数据库迁移）
    sidebarDisplay: "expanded",
    folderColorTheme: DEFAULT_THEME_KEY,
    folderColorCustomLight: "",
    folderColorCustomDark: "",
  });

  // 加载设置数据
  useEffect(() => {
    const loadSettings = async () => {
      setLoading(true);
      try {
        // 并行加载 basic 与 feature 两组设置（功能设置 Tab 需要 feature 组）
        const [basicResponse, featureResponse] = await Promise.all([
          fetch("/api/settings?group=basic"),
          fetch("/api/settings?group=feature"),
        ]);

        if (!basicResponse.ok) {
          const errorData = await basicResponse.json().catch(() => ({}));
          console.error("Load settings failed:", errorData);
          throw new Error(errorData.error || "加载设置失败");
        }

        const [basicData, featureData] = await Promise.all([
          basicResponse.json(),
          featureResponse.ok ? featureResponse.json() : Promise.resolve({}),
        ]);

        const data = { ...basicData, ...featureData };

        const sanitizedData = Object.keys(data).reduce(
          (acc, key) => ({
            ...acc,
            [key]: data[key] ?? "", // 使用空字符串替代 undefined
          }),
          {}
        );

        setSettings((prev) => ({
          ...prev,
          ...sanitizedData,
        }));
      } catch (error) {
        console.error("Load settings error:", error);
        toast.error(error instanceof Error ? error.message : "加载设置失败");
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, []);

  // 处理输入变化
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSettings((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // 处理开关变化（布尔值以 "true"/"false" 字符串存储，与 settings 数据契约保持一致）
  const handleSwitchChange = (name: string, checked: boolean) => {
    setSettings((prev) => ({
      ...prev,
      [name]: checked ? "true" : "false",
    }));
  };

  // 处理下拉选择（层级上限等数值型设置）
  const handleSelectChange = (name: string, value: string) => {
    setSettings((prev) => ({ ...prev, [name]: value }));
  };

  // 提交表单
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
  
      const saveSettingPromises = [];
  
      // 根据当前标签页筛选需要保存的设置项
      const settingsToSave = (() => {
        switch (activeTab) {
          case "basicInfo":
            return {
              websiteName: settings.websiteName,
            };
          case "statistics":
            return {
              googleAnalyticsId: settings.googleAnalyticsId,
              clarityId: settings.clarityId
            };
          case "footerSettings":
            return {
              copyrightText: settings.copyrightText,
              contactEmail: settings.contactEmail
            };
          case "socialMedia":
            return {
              githubUrl: settings.githubUrl,
              twitterUrl: settings.twitterUrl,
              discordUrl: settings.discordUrl,
              weixinUrl: settings.weixinUrl,
              weiboUrl: settings.weiboUrl,
              bilibiliUrl: settings.bilibiliUrl,
              zhihuUrl: settings.zhihuUrl,
              youtubeUrl: settings.youtubeUrl,
              linkedinUrl: settings.linkedinUrl,
              showCommunityLinks: settings.showCommunityLinks ?? "true"
            };
          case "featureSettings":
            return {
              showSearchPath: settings.showSearchPath ?? "true",
              folderDepthControl: settings.folderDepthControl ?? "false",
              folderMaxDepth: settings.folderMaxDepth ?? "3",
              sidebarDisplay: settings.sidebarDisplay ?? "expanded",
              folderColorTheme: settings.folderColorTheme ?? DEFAULT_THEME_KEY,
              folderColorCustomLight: settings.folderColorCustomLight ?? "",
              folderColorCustomDark: settings.folderColorCustomDark ?? "",
            };
          default:
            return {};
        }
      })();
  
      // 处理图片上传（仅针对基本信息标签页）
      if (activeTab === "basicInfo") {
        const logoInput = document.getElementById('logoUrl') as HTMLInputElement;
        const faviconInput = document.getElementById('faviconUrl') as HTMLInputElement;
  
        if (logoInput && logoInput.files && logoInput.files.length > 0) {
          const logoFile = logoInput.files[0];
          const logoFormData = new FormData();
          logoFormData.append('settingKey', 'logoUrl');
          logoFormData.append('file', logoFile);
          saveSettingPromises.push(
            updateSettingImage(logoFormData)
          );
        }
  
        if (faviconInput && faviconInput.files && faviconInput.files.length > 0) {
          const faviconFile = faviconInput.files[0];
          const faviconFormData = new FormData();
          faviconFormData.append('settingKey', 'faviconUrl');
          faviconFormData.append('file', faviconFile);
          saveSettingPromises.push(
            updateSettingImage(faviconFormData)
          );
        }
      }
  
      // 添加基本设置保存到 saveSettingPromises
      saveSettingPromises.push(
        fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settingsToSave),
        }).then(async response => {
          if (!response.ok) {
            const errorData = await response.json();
            console.error("API error response:", errorData);
            throw new Error(errorData.error || "保存失败");
          }
          return response.json();
        })
      );
  
      // 并行处理所有操作
      await Promise.all(saveSettingPromises);

      toast.success(`设置已保存`);

      // 主动失效前端 sessionStorage 缓存，并通过事件/storage 事件
      // 通知当前及其他标签页的所有 useSettings/useSettingImages 组件
      // 立即重新拉取最新数据，无需等待 30 秒 TTL 过期
      // 注意：不调用 revalidateData()，因为它会触发 revalidatePath('/', 'layout')
      // 导致客户端路由刷新、组件 state 重置（activeTab 跳回"基本信息"）
      notifySettingsUpdated();
    } catch (error) {
      console.error("Save settings failed:", error);
      toast.error(error instanceof Error ? error.message : "保存设置失败");
    } finally {
      setLoading(false);
    }
  };

  // 数据库可能存到非法值：展示层收敛到合法枚举，避免 Select 空白 / 色板无选中
  const sidebarDisplayValue = ["expanded", "icon", "collapsed"].includes(settings.sidebarDisplay)
    ? settings.sidebarDisplay
    : "expanded";
  const colorThemeValue =
    FOLDER_COLOR_PRESETS.some((p) => p.key === settings.folderColorTheme) ||
    settings.folderColorTheme === CUSTOM_THEME_KEY
      ? settings.folderColorTheme
      : DEFAULT_THEME_KEY;
  const customHexValid =
    isValidHex(settings.folderColorCustomLight) && isValidHex(settings.folderColorCustomDark);

  return (
    <div className="h-full bg-background">
      <AdminHeader title="基础设置" />

      <div className="mx-auto px-4 py-12 bg-background">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto space-y-8">
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as typeof activeTab)}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-5 mb-6">
              <TabsTrigger value="basicInfo">基本信息</TabsTrigger>
              <TabsTrigger value="statistics">统计代码</TabsTrigger>
              <TabsTrigger value="footerSettings">页脚</TabsTrigger>
              <TabsTrigger value="socialMedia">社交媒体</TabsTrigger>
              <TabsTrigger value="featureSettings">功能设置</TabsTrigger>
            </TabsList>

            <TabsContent value="basicInfo">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground font-normal">
                  基本信息
                </p>
                <Card>
                  <CardHeader className="border-b border-border">
                    <CardTitle>基本信息</CardTitle>
                    <CardDescription>设置网站的基本信息</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4 p-6">
                    <div className="grid gap-2">
                      <Label htmlFor="websiteName">网站名称</Label>
                      <Input
                        id="websiteName"
                        name="websiteName"
                        value={settings.websiteName}
                        onChange={handleChange}
                        placeholder="输入网站名称"
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label>网站Logo</Label>
                      <LogoUploader />
                    </div>

                    <div className="grid gap-2">
                      <Label>网站图标</Label>
                      <FaviconUploader />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="statistics">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground font-normal">
                  统计代码
                </p>
                <Card>
                  <CardHeader className="border-b border-border">
                    <CardTitle>统计代码</CardTitle>
                    <CardDescription>设置网站的统计代码</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4 p-6">
                    <div className="grid gap-2">
                      <Label htmlFor="googleAnalyticsId">
                        Google Analytics ID
                      </Label>
                      <Input
                        id="googleAnalyticsId"
                        name="googleAnalyticsId"
                        value={settings.googleAnalyticsId}
                        onChange={handleChange}
                        placeholder="G-XXXXXXXXXX"
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="clarityId">Microsoft Clarity ID</Label>
                      <Input
                        id="clarityId"
                        name="clarityId"
                        value={settings.clarityId}
                        onChange={handleChange}
                        placeholder="XXXXXXXXXX"
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="footerSettings">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground font-normal">
                  页脚设置
                </p>
                <FooterSettingsCard
                  settings={settings}
                  handleChange={handleChange}
                />
              </div>
            </TabsContent>

            <TabsContent value="socialMedia">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground font-normal">
                  交流平台 / 社交媒体链接
                </p>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">前端展示入口</CardTitle>
                    <CardDescription>
                      开启后前端页脚展示「交流平台」入口；关闭后前端完全不渲染该区块（不是隐藏样式，而是不输出 DOM）。
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="showCommunityLinks" className="cursor-pointer">
                        展示交流平台入口
                      </Label>
                      <Switch
                        id="showCommunityLinks"
                        checked={settings.showCommunityLinks !== "false"}
                        onCheckedChange={(checked) =>
                          handleSwitchChange("showCommunityLinks", checked)
                        }
                      />
                    </div>
                  </CardContent>
                </Card>
                <SocialMediaCard
                  settings={settings}
                  handleChange={handleChange}
                />
              </div>
            </TabsContent>

            <TabsContent value="featureSettings">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground font-normal">
                  功能设置
                </p>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">搜索路径显示</CardTitle>
                    <CardDescription>
                      开启后，搜索结果中的每个书签会显示其所在路径（合集 › 一级 › 二级），
                      便于在书签较多时快速定位；关闭后搜索结果更简洁。
                      该设置仅在搜索时生效，正常浏览页面不会显示路径。
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="showSearchPath" className="cursor-pointer">
                        显示书签所在路径
                      </Label>
                      <Switch
                        id="showSearchPath"
                        checked={settings.showSearchPath === "true"}
                        onCheckedChange={(checked) =>
                          handleSwitchChange("showSearchPath", checked)
                        }
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">目录树层级上限</CardTitle>
                    <CardDescription>
                      默认限制 3 层，最高上限锁定 5 层（服务端强制，无法通过接口绕过）。
                      关闭调节开关时固定为默认 3 层；开启后可选择 1~5 层。
                      注意：调低上限不会删除已有的深层文件夹，只会阻止在其下继续新建或移动。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="folderDepthControl" className="cursor-pointer">
                        启用层级上限调节
                      </Label>
                      <Switch
                        id="folderDepthControl"
                        checked={settings.folderDepthControl === "true"}
                        onCheckedChange={(checked) =>
                          handleSwitchChange("folderDepthControl", checked)
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="folderMaxDepth" className="cursor-pointer shrink-0">
                        最大层级
                      </Label>
                      <Select
                        value={String(settings.folderMaxDepth ?? "3")}
                        onValueChange={(value) => handleSelectChange("folderMaxDepth", value)}
                        disabled={settings.folderDepthControl !== "true"}
                      >
                        <SelectTrigger className="w-32" id="folderMaxDepth">
                          <SelectValue placeholder="选择层级" />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4, 5].map((depth) => (
                            <SelectItem key={depth} value={String(depth)}>
                              {depth} 层
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                </Card>

                {/* 12-10：侧边栏默认显示方式（后台全站全局配置） */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">侧边栏默认显示方式</CardTitle>
                    <CardDescription>
                      全站全局配置，管理员设置一次，所有访客一致。只决定打开网站时的默认形态；
                      左上角的按钮始终可以点开或收起侧边栏，后台管理端不受此设置影响。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="sidebarDisplay" className="cursor-pointer shrink-0">
                        默认形态
                      </Label>
                      <Select
                        value={sidebarDisplayValue}
                        onValueChange={(value) => handleSelectChange("sidebarDisplay", value)}
                      >
                        <SelectTrigger className="w-56" id="sidebarDisplay">
                          <SelectValue placeholder="选择默认形态" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="expanded">正常展开（默认）</SelectItem>
                          <SelectItem value="icon">仅显示图标</SelectItem>
                          <SelectItem value="collapsed">默认收起</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      「默认收起」不是隐藏：页面默认只展示文件夹与书签，左上角按钮仍可随时打开侧边栏；
                      「仅显示图标」用于减少侧边栏占用的横向空间。
                    </p>
                  </CardContent>
                </Card>

                {/* 12-10：书签夹全站色板（零数据库结构变更） */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">书签夹颜色</CardTitle>
                    <CardDescription>
                      全站统一配色：管理员选择一次，所有文件夹与所有访客一致，不新增数据库字段。
                      每个预设内置「浅色主题 / 深色主题」一对颜色，切换主题自动协调。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {FOLDER_COLOR_PRESETS.map((preset) => {
                        const active = colorThemeValue === preset.key;
                        return (
                          <button
                            key={preset.key}
                            type="button"
                            onClick={() => handleSelectChange("folderColorTheme", preset.key)}
                            className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors ${
                              active
                                ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                                : "border-border/60 hover:border-primary/50"
                            }`}
                            aria-pressed={active}
                          >
                            <span className="flex shrink-0 overflow-hidden rounded-md border border-border/40">
                              <span className="block h-6 w-3.5" style={{ background: preset.light }} />
                              <span className="block h-6 w-3.5" style={{ background: preset.dark }} />
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium">{preset.label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleSelectChange("folderColorTheme", CUSTOM_THEME_KEY)}
                        className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors ${
                          colorThemeValue === CUSTOM_THEME_KEY
                            ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                            : "border-border/60 hover:border-primary/50"
                        }`}
                        aria-pressed={colorThemeValue === CUSTOM_THEME_KEY}
                      >
                        <span className="flex h-6 w-7 shrink-0 items-center justify-center rounded-md border border-dashed border-border/60 text-[11px] text-muted-foreground">
                          +
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium">自定义</span>
                      </button>
                    </div>

                    {colorThemeValue === CUSTOM_THEME_KEY && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label htmlFor="folderColorCustomLight">浅色主题显示色（#RRGGBB）</Label>
                          <Input
                            id="folderColorCustomLight"
                            name="folderColorCustomLight"
                            value={settings.folderColorCustomLight}
                            onChange={handleChange}
                            placeholder="#5E9FD6"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="folderColorCustomDark">深色主题显示色（#RRGGBB）</Label>
                          <Input
                            id="folderColorCustomDark"
                            name="folderColorCustomDark"
                            value={settings.folderColorCustomDark}
                            onChange={handleChange}
                            placeholder="#0E9F6E"
                          />
                        </div>
                        <p className={`text-xs sm:col-span-2 ${customHexValid ? "text-muted-foreground" : "text-destructive"}`}>
                          {customHexValid
                            ? "两个颜色格式均合法，保存后生效。"
                            : "两个都必须填写合法的 #RRGGBB；任一为空或非法时，前台会自动回退到「默认颜色」配色。"}
                        </p>
                      </div>
                    )}

                    <p className="text-xs text-muted-foreground">
                      「默认颜色」与站点原有浅蓝 / 宝石绿一致，可用于恢复原始颜色。保存后刷新前台页面即可生效；
                      后台与前台是不同页面，切换时会自动重新加载。
                    </p>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end">
            <Button type="submit" disabled={loading}>
              {loading ? "保存中..." : "保存设置"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}


// 添加 Logo 上传组件
function LogoUploader() {
  const { images, isLoading, error } = useSettingImages("logoUrl");
  const [currentLogoUrl, setCurrentLogoUrl] = useState("");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;

    const file = e.target.files[0];
    const reader = new FileReader();

    reader.onload = (event) => {
      const base64 = event.target?.result as string;

      // 立即展示预览
      setCurrentLogoUrl(base64);
    };

    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        <div className="relative w-[260px] h-[60px] border rounded bg-background">
          {isLoading ? (
            <div className="w-full h-full flex items-center justify-center">
              <Skeleton className="w-full h-full" />
            </div>
          ) : (
            <Image
              src={currentLogoUrl || images?.[0]?.url || "/logo.svg"}
              alt="当前Logo"
              fill
              className="object-contain p-2"
            />
          )}
        </div>
        <Input
          id="logoUrl"
          type="file"
          accept="image/png,image/jpeg"
          onChange={handleFileChange}
          className="max-w-[200px] bg-muted"
        />
      </div>
      <p className="text-sm text-muted-foreground">
        建议尺寸：520x120px，支持PNG、JPG格式
      </p>
    </div>
  );
};

function FaviconUploader() {
  const { images, isLoading, error } = useSettingImages("faviconUrl");
  const [currentFaviconUrl, setCurrentFaviconUrl] = useState("");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;

    const file = e.target.files[0];
    const reader = new FileReader();

    reader.onload = (event) => {
      const base64 = event.target?.result as string;

      // 立即展示预览
      setCurrentFaviconUrl(base64);
    };

    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        {isLoading ? (
          <div className="relative w-[32px] h-[32px] border rounded bg-background">
            <Skeleton className="w-full h-full" />
          </div>
        ) : (
          <div className="relative w-[32px] h-[32px] border rounded bg-background">
            <Image
              src={currentFaviconUrl || images?.[0]?.url || "/favicon.ico"}
              alt="当前图标"
              fill
              className="object-contain p-1"
            />
          </div>
        )}
        <Input
          id="faviconUrl"
          type="file"
          accept=".ico,.png"
          onChange={handleFileChange}
          className="max-w-[200px] bg-muted"
        />
      </div>
      <p className="text-sm text-muted-foreground">
        建议尺寸：512x512px，支持ICO、PNG格式
      </p>
    </div>
  );
};
