"use client";

import Script from "next/script";

/**
 * Clarity / GA 的 ID 只会由字母、数字、连字符组成。
 * 这里做白名单过滤后再拼进 <script>，避免后台把 ID 填成
 * `";alert(1);//` 之类的内容造成存储型 XSS。
 */
function sanitizeAnalyticsId(id?: string): string {
  return (id || '').replace(/[^A-Za-z0-9-]/g, '');
}

export function Analytics({ clarityId }: { clarityId?: string }) {
  const safeClarityId = sanitizeAnalyticsId(clarityId);

  return (
    <>
    {/* Microsoft Clarity Script */}
      {!!safeClarityId && (
        <Script id="clarity" strategy="afterInteractive">
        {`
            (function(c,l,a,r,i,t,y){
                c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window, document, "clarity", "script", "${safeClarityId}");
          `}
       </Script>
      )}
    </>
  );
}