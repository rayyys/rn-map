/**
 * ExternalLink —— 包一层 expo-router 的 <Link>,在原生端改用应用内浏览器打开
 * ---------------------------------------------------------------------------
 * 这个例子专门展示两件事(都是阶段 1 容易忽略的点):
 * 1) 组件可以包装另一个组件,只覆写其中几个 props(这里只接管 onPress),其余全透传
 * 2) 事件处理函数就是一个箭头函数,不需要 @click / v-on 指令;它是 async 的也没问题
 */
import { Href, Link } from 'expo-router';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import { type ComponentProps } from 'react';

/**
 * ComponentProps<typeof Link> —— 自动从组件推导它的 props 类型,不用手写。
 * Omit<…, 'href'> —— 排除掉原来的 href 类型,因为下面要把它收紧成 `Href & string`
 * (只允许传字符串路径,不允许对象形式)。这一行是 TS 类型体操里最常用的三个工具类型之一。
 */
type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: Href & string };

export function ExternalLink({ href, ...rest }: Props) {
  return (
    <Link
      target="_blank"
      // 展开顺序决定优先级:{...rest} 在前、href/onPress 在后,
      // 所以调用方传的 href 会被这里“接管”成自己的逻辑。React 里后面的同名 prop 覆盖前面的。
      {...rest}
      href={href}
      // 原生端没有“默认浏览器”,所以自己拦下点击,换成应用内浏览器。
      // event.preventDefault() 和 DOM 事件语义一致 —— 阻止 Link 自己的默认跳转。
      // `process.env.EXPO_OS !== 'web'` 是 Expo 提供的运行期平台判断,
      // 相当于 Vue 里的 `#ifndef H5` 条件编译(但是真跑到运行时才判断)。
      onPress={async (event) => {
        if (process.env.EXPO_OS !== 'web') {
          // Prevent the default behavior of linking to the default browser on native.
          event.preventDefault();
          // Open the link in an in-app browser.
          await openBrowserAsync(href, {
            presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
          });
        }
      }}
    />
  );
}
