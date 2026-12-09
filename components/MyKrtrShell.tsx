import type {ReactNode} from 'react';
import {LOGO_PATH} from '@/lib/mykrtr/branding';
export default function MyKrtrShell({children}:{children:ReactNode}){
 return <div className="min-h-screen bg-slate-100 py-6 text-[#18232b]"><div className="mx-auto max-w-3xl overflow-hidden bg-white shadow-sm"><header className="border-b-4 border-[#bd1223] bg-[#24263d] px-6 py-7"><img src={LOGO_PATH} width="320" height="153" alt="My KRTR Local" className="mx-auto h-auto w-80 max-w-full"/></header><main className="break-words p-6 text-lg leading-relaxed sm:p-10">{children}</main><footer className="border-t border-slate-200 px-6 py-5 text-base text-slate-600 sm:px-10">My KRTR Local · <a href="/" className="underline">Visit KRTR Local</a></footer></div></div>;
}
