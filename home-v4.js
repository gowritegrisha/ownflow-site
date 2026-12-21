const IC = {"bell": "M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4", "bk": "M9 5.500h12v13H9L3 12zM12.500 9.500l5 5M17.500 9.500l-5 5", "bot": "M12 3v3M6 7h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 12v2M15 12v2", "cal": "M4.500 6h15v14h-15zM4.500 10.500h15M8.500 3.500V8M15.500 3.500V8", "cam": "M3 7h12v10H3zM15 11l6-3.500v9L15 13", "chat": "M4 5h16v11H10l-4 4v-4H4z", "cloud": "M6.500 18.500a4 4 0 0 1-.6-7.950 6.500 6.500 0 0 1 12.400-1A4.600 4.600 0 0 1 18 18.500z", "end": "M4 14c4.500-4 11.500-4 16 0l-2.500 2.500-3-1.500v-2.200a9 9 0 0 0-5 0V15l-3 1.500z", "find": "M10.500 4a6.500 6.500 0 1 0 .1 0M15.500 15.500L20 20", "gear": "M4 7h4m5 0h7M4 17h7m5 0h4M8 4.500h5v5H8zM11 14.500h5v5h-5z", "home": "M4 10.500L12 4l8 6.500V20h-5.500v-6h-5v6H4z", "lap": "M5 5h14v10H5zM2.500 18.500h19", "mail": "M3.500 6h17v12h-17zM4 7l8 6.500L20 7", "mic": "M9 5.500a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3", "more": "M12 5v.1M12 12v.1M12 19v.1", "note": "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3", "pause": "M8 5v14M16 5v14", "phone": "M8 2.500h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM10.500 18.500h3", "play": "M7 4.500l12 7.500-12 7.500z", "plug": "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4", "ppl": "M9 11.500a3.500 3.500 0 1 0-.1 0M2.500 19.500a6.500 6.500 0 0 1 13 0M16 11.500a3 3 0 0 0 0-6M17.500 14a6 6 0 0 1 4 5.500", "smile": "M12 3a9 9 0 1 0 .1 0M8.500 14a4 4 0 0 0 7 0M9 9.500v.1M15 9.500v.1", "spark": "M12 3l1.900 6.100L20 11l-6.100 1.900L12 19l-1.900-6.100L4 11l6.100-1.900zM19 16v4M17 18h4", "up": "M12 19V5M6 11l6-6 6 6", "wave": "M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3"}, SI = {"claude": "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z", "cursor": "M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23", "gmail": "M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z", "googlecalendar": "M18.316 5.684H24v12.632h-5.684V5.684zM5.684 24h12.632v-5.684H5.684V24zM18.316 5.684V0H1.895A1.894 1.894 0 0 0 0 1.895v16.421h5.684V5.684h12.632zm-7.207 6.25v-.065c.272-.144.5-.349.687-.617s.279-.595.279-.982c0-.379-.099-.72-.3-1.025a2.05 2.05 0 0 0-.832-.714 2.703 2.703 0 0 0-1.197-.257c-.6 0-1.094.156-1.481.467-.386.311-.65.671-.793 1.078l1.085.452c.086-.249.224-.461.413-.633.189-.172.445-.257.767-.257.33 0 .602.088.816.264a.86.86 0 0 1 .322.703c0 .33-.12.589-.36.778-.24.19-.535.284-.886.284h-.567v1.085h.633c.407 0 .748.109 1.02.327.272.218.407.499.407.843 0 .336-.129.614-.387.832s-.565.327-.924.327c-.351 0-.651-.103-.897-.311-.248-.208-.422-.502-.521-.881l-1.096.452c.178.616.505 1.082.977 1.401.472.319.984.478 1.538.477a2.84 2.84 0 0 0 1.293-.291c.382-.193.684-.458.902-.794.218-.336.327-.72.327-1.149 0-.429-.115-.797-.344-1.105a2.067 2.067 0 0 0-.881-.689zm2.093-1.931l.602.913L15 10.045v5.744h1.187V8.446h-.827l-2.158 1.557zM22.105 0h-3.289v5.184H24V1.895A1.894 1.894 0 0 0 22.105 0zm-3.289 23.5l4.684-4.684h-4.684V23.5zM0 22.105C0 23.152.848 24 1.895 24h3.289v-5.184H0v3.289z", "googlemeet": "M5.53 2.13 0 7.75h5.53zm.398 0v5.62h7.608v3.65l5.47-4.45c-.014-1.22.031-2.25-.025-3.46-.148-1.09-1.287-1.47-2.236-1.36zM23.1 4.32c-.802.295-1.358.995-2.047 1.49-2.506 2.05-4.982 4.12-7.468 6.19 3.025 2.59 6.04 5.18 9.065 7.76 1.218.671 1.428-.814 1.328-1.64v-13a.828.828 0 0 0-.877-.825zM.038 8.15v7.7h5.53v-7.7zm13.577 8.1H6.008v5.62c3.864-.006 7.737.011 11.58-.009 1.02-.07 1.618-1.12 1.468-2.07v-2.51l-5.47-4.68v3.65zm-13.577 0c.02 1.44-.041 2.88.033 4.31.162.948 1.158 1.43 2.047 1.31h3.464v-5.62z", "microsoftteams": "M20.625 8.127q-.55 0-1.025-.205-.475-.205-.832-.563-.358-.357-.563-.832Q18 6.053 18 5.502q0-.54.205-1.02t.563-.837q.357-.358.832-.563.474-.205 1.025-.205.54 0 1.02.205t.837.563q.358.357.563.837.205.48.205 1.02 0 .55-.205 1.025-.205.475-.563.832-.357.358-.837.563-.48.205-1.02.205zm0-3.75q-.469 0-.797.328-.328.328-.328.797 0 .469.328.797.328.328.797.328.469 0 .797-.328.328-.328.328-.797 0-.469-.328-.797-.328-.328-.797-.328zM24 10.002v5.578q0 .774-.293 1.46-.293.685-.803 1.194-.51.51-1.195.803-.686.293-1.459.293-.445 0-.908-.105-.463-.106-.85-.329-.293.95-.855 1.729-.563.78-1.319 1.336-.756.557-1.67.861-.914.305-1.898.305-1.148 0-2.162-.398-1.014-.399-1.805-1.102-.79-.703-1.312-1.664t-.674-2.086h-5.8q-.411 0-.704-.293T0 16.881V6.873q0-.41.293-.703t.703-.293h8.59q-.34-.715-.34-1.5 0-.727.275-1.365.276-.639.75-1.114.475-.474 1.114-.75.638-.275 1.365-.275t1.365.275q.639.276 1.114.75.474.475.75 1.114.275.638.275 1.365t-.275 1.365q-.276.639-.75 1.113-.475.475-1.114.75-.638.276-1.365.276-.188 0-.375-.024-.188-.023-.375-.058v1.078h10.875q.469 0 .797.328.328.328.328.797zM12.75 2.373q-.41 0-.78.158-.368.158-.638.434-.27.275-.428.639-.158.363-.158.773 0 .41.158.78.159.368.428.638.27.27.639.428.369.158.779.158.41 0 .773-.158.364-.159.64-.428.274-.27.433-.639.158-.369.158-.779 0-.41-.158-.773-.159-.364-.434-.64-.275-.275-.639-.433-.363-.158-.773-.158zM6.937 9.814h2.25V7.94H2.814v1.875h2.25v6h1.875zm10.313 7.313v-6.75H12v6.504q0 .41-.293.703t-.703.293H8.309q.152.809.556 1.5.405.691.985 1.19.58.497 1.318.779.738.281 1.582.281.926 0 1.746-.352.82-.351 1.436-.966.615-.616.966-1.43.352-.815.352-1.752zm5.25-1.547v-5.203h-3.75v6.855q.305.305.691.452.387.146.809.146.469 0 .879-.176.41-.175.715-.48.304-.305.48-.715t.176-.879Z", "notion": "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z", "openai": "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z", "slack": "M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z", "zoom": "M5.033 14.649H.743a.74.74 0 0 1-.686-.458.74.74 0 0 1 .16-.808L3.19 10.41H1.06A1.06 1.06 0 0 1 0 9.35h3.957c.301 0 .57.18.686.458a.74.74 0 0 1-.161.808L1.51 13.59h2.464c.585 0 1.06.475 1.06 1.06zM24 11.338c0-1.14-.927-2.066-2.066-2.066-.61 0-1.158.265-1.537.686a2.061 2.061 0 0 0-1.536-.686c-1.14 0-2.066.926-2.066 2.066v3.311a1.06 1.06 0 0 0 1.06-1.06v-2.251a1.004 1.004 0 0 1 2.013 0v2.251c0 .586.474 1.06 1.06 1.06v-3.311a1.004 1.004 0 0 1 2.012 0v2.251c0 .586.475 1.06 1.06 1.06zM16.265 12a2.728 2.728 0 1 1-5.457 0 2.728 2.728 0 0 1 5.457 0zm-1.06 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0zm-4.82 0a2.728 2.728 0 1 1-5.458 0 2.728 2.728 0 0 1 5.457 0zm-1.06 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0z"};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const i = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC[n] + '"/></svg>';
const s = n => '<svg class="s' + (n === 'zoom' ? ' zm' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + SI[n] + '"/></svg>';
// ?still=1 shows every scene finished, as Reduce Motion does
const still = new URLSearchParams(location.search).get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const html = document.documentElement, narrow = () => innerWidth <= 1100;
let paused = false;
html.classList.add('js'); if (still) html.classList.add('still');

/* ---------- drawing helpers ---------- */
const A = { own: 'assets/home/ownflow.webp', slack: 'assets/home/slack.webp', notion: 'assets/home/notion.webp', claude: 'assets/home/claude.webp', cursor: 'assets/home/cursor.webp', mira: 'assets/home/mira.webp', leo: 'assets/home/leo.webp', alex: 'assets/home/alex.webp' };
const img = n => '<img src="' + A[n] + '" alt="">';
const mt = '<span class="mt"><i></i><i></i><i></i><i></i><i></i></span>';
const gmail = '<svg viewBox="0 0 88 66"><use href="#ml"/></svg>', gmeet = '<svg viewBox="0 0 88 72"><use href="#gm"/></svg>';
const mailIcon = gmail;
const row = (icon, app, text, time, cls = '') => '<div class="dr ' + cls + '">' + icon + '<div><b>' + app + '</b><div>' + text + '</div></div><small>' + time + '</small></div>';
const pane = (n, bar, body) => '<div class="pane p' + n + '"><div class="bar">' + bar + '</div>' + body + '</div>';
const split = (rows, a, b, cls = '') => '<div class="spl p1 ' + cls + '" style="--sp:' + rows + '">' + a + b + '</div>';
const sub = (bar, body) => '<div class="pane"><div class="bar">' + bar + '</div>' + body + '</div>';
const stat = (a, b, c) => '<div class="stat' + (c.length > 30 ? ' lg' : '') + '"><span><i class="dot"></i>' + a + '</span><span class="hm">' + b + '</span><span class="r">' + c + '</span></div>';
const ask = t => '<div class="ask">' + t + '<i>' + i('up') + '</i></div>';
const side = (on, rec) => '<aside class="sb"><div class="lt"><i></i><i></i><i></i>Ownflow</div><p class="q">' + i('find') + 'Search</p>'
  + [['home', 'Home'], ['wave', 'Dictation'], ['chat', 'Ask'], ['plug', 'Connect']].map(([k, t]) => '<p class="' + (on === t ? 'on' : '') + '">' + i(k) + t + '</p>').join('')
  + '<h6>Today</h6>' + [['Pilot kickoff', '10:00', 1], ['Room options', '9:12'], ['Reply to Nina', '8:40']].map(([t, h, m]) => '<p class="' + (m && on === 'note' ? 'on' : '') + '">' + (m && rec ? '<span class="dot h"></span>' : i(m ? 'wave' : 'note')) + '<em>' + t + '</em><span>' + (m && rec ? 'now' : h) + '</span></p>').join('')
  + '<h6>Yesterday</h6>' + ['Workshop planning', 'Floor plan notes', 'Call with the studio'].map(t => '<p>' + i('note') + '<em>' + t + '</em></p>').join('')
  + '<h6>Last week</h6>' + ['Budget for the spring'].map(t => '<p>' + i('wave') + '<em>' + t + '</em></p>').join('')
  + '<p class="low">' + i('phone') + 'iPhone keyboard</p><p>' + i('gear') + 'Settings</p></aside>';
const tile = (who, face) => '<div data-p="' + who + '">' + img(face) + mt + '<span>' + who + '</span></div>';
const meet = () => '<div class="meet"><div class="gr">' + tile('Mira', 'mira') + tile('Leo', 'leo') + tile('You', 'alex')
  + '<div class="bot">' + img('own') + '<span>Ownflow notetaker</span></div></div><div class="ct">' + ['mic', 'cam', 'smile', 'more', 'end'].map(k => '<i>' + i(k) + '</i>').join('') + '</div></div>';
const line = (time, who, text) => '<div class="tl' + (who === 'You' ? ' y' : '') + '" data-w="' + who + '"><time>' + time + '</time><div><b>' + who + '</b>' + text + '</div></div>';
const chip = (icon, text, cls = '') => '<span class="chip ' + cls + '">' + icon + text + '</span>';
/* The shortcut the first scene shows: one value. The keycaps and the status line both read it. */
const SHORTCUT = [['⌥', 'option'], ['⌘', 'command']];
const key = SHORTCUT.map(([c, n]) => '<span class="fn"><i>' + c + '</i><em>' + n + '</em></span>').join('');
const shortcutText = SHORTCUT.map(k => k[0]).join(' ') + ' to talk';

/* ---------- one timeline per scene ----------
   A scene lists its steps once. Normally each step gets a timer. When motion is off,
   or the visitor pauses, every step runs at once, so the still frame is the end state. */
function play(root, scene, bag, done) {
  const steps = [], at = (ms, f) => steps.push([ms, f]), el = x => typeof x === 'string' ? $(x, root) : x;
  const kit = {
    at, el, root,
    show: (x, ms) => at(ms, () => $$(x, root).forEach(e => e.classList.add('on'))),
    cls: (x, c, ms, on = true) => at(ms, () => el(x) && el(x).classList.toggle(c, on)),
    put: (x, h, ms) => at(ms, () => { if (el(x)) el(x).innerHTML = h }),
    type: (x, text, ms, dur) => { const w = text.match(/\S+\s*/g); w.forEach((_, k) => at(ms + dur * k / w.length, () => { if (el(x)) el(x).textContent = w.slice(0, k + 1).join('') })) },
    view: (n, ms) => at(ms, () => { root.dataset.v = n }),
    move: (x, ms, fx = .5, fy = .5) => at(ms, () => {
      const p = $('.ptr', root), t = el(x); if (!p || !t || !t.offsetWidth) { if (p) p.style.opacity = 0; return }
      const a = root.getBoundingClientRect(), b = t.getBoundingClientRect(), z = a.width / root.offsetWidth || 1;
      p.style.opacity = 1; p.style.transform = 'translate(' + ((b.left - a.left + b.width * fx) / z - 4) + 'px,' + ((b.top - a.top + b.height * fy) / z - 3) + 'px)';
    }),
    tap: ms => { at(ms, () => $('.ptr', root) && $('.ptr', root).classList.add('dn')); at(ms + 170, () => $('.ptr', root) && $('.ptr', root).classList.remove('dn')) },
  };
  scene(kit);
  steps.sort((a, b) => a[0] - b[0]);
  if (done) { steps.forEach(x => x[1]()); const p = $('.ptr', root); if (p) p.remove() }
  else steps.forEach(([ms, f]) => bag.push(setTimeout(f, ms)));
}
const stop = bag => { bag.forEach(clearTimeout); bag.length = 0 };
const ptr = '<div class="ptr"><svg viewBox="0 0 22 26"><path d="M3 2l15.500 14.200-7.300.5 4.100 7.700-3.300 1.600-4-7.900L3 23z" fill="#111" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/></svg></div>';

/* ---------- the six scenes ---------- */
const CHOICE = [{"icon": "lap", "name": "On this Mac", "line": "A local model. The audio stays here. Free.", "facts": ["Stays on this Mac", "Nobody new", "Nothing. It’s free"]}, {"icon": "cloud", "name": "Ownflow cloud", "line": "Your Mac captures the call. A larger model transcribes it.", "facts": ["Goes to Ownflow", "Nobody new", "An account"]}, {"icon": "bot", "name": "Ownflow bot", "line": "A visible notetaker joins this Google Meet by invitation.", "facts": ["The bot records the call", "One visible guest", "An account"]}];
const CONNECTORS = ["googlemeet", "zoom", "slack", "googlecalendar", "gmail", "microsoftteams", "claude", "openai", "cursor"];
const WORDS = ['I’ll send the invitations to all five teams before lunch today.', 'Add a read-only mode to the project folder and keep the current tests green.'];
const mail = 'Hi everyone,\n\nThank you for joining the pilot. You can open the project folder now. Access is read-only until our first review on Friday at six.\n\nIf the link asks you to sign in twice, tell me and I’ll fix it.\n\nAlex';
const SCENES = [
  { id: 'dictate', tab: 'Dictate anywhere', ms: 10500, text: 'A person holds one key and talks. The words land in a Slack message, then in Cursor, and both stay in the dictation history.',
    html: () => side('Dictation')
      + pane(0, i('wave') + 'Dictation', '<div class="in"><div class="ti" style="margin-bottom:12px">Today</div><div class="dl">'
        + row(img('cursor'), 'Cursor', WORDS[1], 'now', 'new n2') + row(img('slack'), 'Slack', WORDS[0], 'now', 'new n1')
        + row('<span class="ic">' + gmail + '</span>', 'Gmail', 'Hi Nina, the floor plan is ready. I’ll bring a printed copy on Friday.', '9:32')
        + row(img('notion'), 'Notion', 'Start with five teams, collect feedback on Friday, then decide what to change.', '8:55')
        + row(img('claude'), 'Claude', 'Compare the two room options for twelve people and tell me what I’m missing.', '8:41')
        + row(img('slack'), 'Slack', 'Morning! I’m in from ten, the studio has the keys.', '8:20')
        + '</div><div class="keys">' + key + '<div><b>Hold to talk</b><small>Let go, and the words are there</small></div><small class="r">Works in any app</small></div></div>')
      + split('316px 1fr',
        sub(img('slack') + '# pilot', '<div class="sl"><div class="m"><span class="av l">L</span><div><b>Leo</b> <small>9:40</small><br>The link works on desktop and phone now.</div></div><div class="m"><span class="av" style="background:#7a5ea8">N</span><div><b>Nina</b> <small>9:41</small><br>Great. Who tells the five teams, and when?</div></div><div class="c c1"><span class="ph0 w1" data-p="Message #pilot"></span><div><span>＋ Aa ☺ @</span><i>➤</i></div></div></div><div class="pill say s1 hot" style="bottom:116px"><span class="ecl"></span>' + mt + '<span class="tx"></span></div>'),
        sub(img('cursor') + 'Cursor', '<div class="cs"><div class="u">Open the project folder to the five pilot teams.</div><div class="g">Read 4 files</div><div>Done. All five teams can open it. Should they be able to edit?</div><div class="c c2"><span class="ph0 w2" data-p="Plan, build, ask anything"></span><div>Agent<i>' + i('up') + '</i></div></div></div><div class="pill say s2 hot" style="bottom:112px"><span class="ecl"></span>' + mt + '<span class="tx"></span></div>'))
      + stat('Parakeet on this Mac', shortcutText, 'Free, no account') + ptr,
    run: k => {
      k.view(1, 0);
      const keys = (on, ms) => k.at(ms, () => $$('.fn', k.root).forEach(e => e.classList.toggle('dn', on)));
      const speak = (n, t0) => {
        k.move('.c' + n, t0, .3, .3); k.tap(t0 + 800); k.cls('.c' + n, 'foc', t0 + 860);
        keys(true, t0 + 1150); k.cls('.s' + n, 'on', t0 + 1200);
        k.type('.s' + n + ' .tx', WORDS[n - 1], t0 + 1600, 2100);
        keys(false, t0 + 3950); k.cls('.s' + n, 'on', t0 + 4000, false);
        k.put('.w' + n, '<span class="land">' + WORDS[n - 1] + '</span>', t0 + 4080); k.show('.n' + n, t0 + 4300);
      };
      speak(1, 250); k.cls('.c1', 'foc', 5700, false); speak(2, 4950);
    } },
  { id: 'transcribe', tab: 'Transcribe meetings', ms: 11000, text: 'A Google Meet with three people. Each line of the transcript appears with the time and the name of the person who said it.',
    html: () => side('note', 1)
      + pane(0, i('note') + 'Pilot kickoff', '<div class="in"><div class="ti">Pilot kickoff</div><div class="chips"><span class="chip rec"><i class="dot h"></i>Recording <span class="tmr">00:00</span></span>' + chip(i('lap'), "On this Mac") + '</div><div class="tls">'
        + line('00:02', 'Mira', 'Are we ready to open this up?')
        + line('00:05', 'You', 'Almost. I’d start small. Let’s invite five teams, and for now let them view the files without changing anything.')
        + line('00:13', 'Mira', 'Five sounds good. Can you reach out?')
        + line('00:16', 'You', 'I’ll send the invitations today.')
        + line('00:19', 'Leo', 'I’ll check the link on a phone first. If it asks people to sign in twice, I’ll tell you.')
        + line('00:26', 'Mira', 'And when do we look at the feedback?')
        + line('00:29', 'You', 'Friday at six. If anyone can change a file, we pause.')
        + '</div>' + ask('Ask about this meeting') + '</div>')
      + pane(1, gmeet + 'Google Meet<span class="r">Pilot kickoff</span>', meet())
      + stat("Transcribing on this Mac", "Nobody new joined the call", "Free, no account") + ptr,
    run: k => {
      k.view(1, 0); k.view(0, 1900);
      const t = $$('.tl', k.root), when = [500, 1700, 3300, 4300, 5300, 7000, 8100];
      t.forEach((e, n) => k.at(when[n], () => {
        e.classList.add('on'); const b = $('.tls', k.root); b.scrollTop = b.scrollHeight;
        $$('.gr>[data-p]', k.root).forEach(x => x.classList.toggle('t', x.dataset.p === e.dataset.w));
        $('.tmr', k.root).textContent = $('time', e).textContent;
      }));
      for (let n = 0; n < 4; n++) k.at(8900 + n * 450, () => { $('.tmr', k.root).textContent = '00:3' + (1 + n) });
    } },
  { id: 'local_cloud_bot', tab: "Local, cloud or bot", ms: 10000, text: "A choice before the call: a local model, the Ownflow cloud, or a visible notetaker that asks first.",
    html: () => side('note')
      + pane(0, i('note') + 'Pilot kickoff', '<div class="in"><div class="ti">Pilot kickoff</div><div class="chips">' + chip(gmeet, 'Google Meet') + chip(i('cal'), 'Today, 10:00') + chip(i('ppl'), '3 people') + '</div><div class="sheet"><div class="ti">' + "How should we take notes?" + '</div>'
        + CHOICE.map(o => '<div class="op">' + i(o.icon) + '<div><b>' + o.name + '</b>' + o.line + '</div><i></i></div>').join('') + '<span class="btn p">Use for this meeting</span></div>'
        + '<div class="facts"><p>The audio<b class="f0"></b></p><p>In the call<b class="f1"></b></p><p>You need<b class="f2"></b></p></div></div>')
      + pane(1, gmeet + 'Google Meet<span class="r" id="rt"></span>', meet())
      + stat('You choose for each meeting', '', "Local is free. Cloud and bot need an account") + ptr,
    run: k => {
      k.view(0, 0);
      const o = $$('.op', k.root), set = n => () => {
        o.forEach((e, j) => e.classList.toggle('on', j === n)); CHOICE[n].facts.forEach((f, j) => { $('.f' + j, k.root).textContent = f });
        $('#rt').textContent = { 'Stays on this Mac': 'Audio stays on this Mac', 'Goes to Ownflow': 'Audio goes to Ownflow' }[CHOICE[n].facts[0]] || 'Bot joins the call'; $('.bot', k.root).classList.toggle('on', CHOICE[n].icon === 'bot');
      };
      $('[data-p=Mira]', k.root).classList.add('t'); set(0)();
      o.forEach((e, n) => { const t = 500 + n * 2300; k.move(e, t, .82, .5); k.tap(t + 800); k.at(t + 860, set(n)) });
      const e = 500 + (o.length - 1) * 2300 + 1700;
      const m = t => '<div class="toast">' + t + '</div>';
      k.at(e, () => $('.meet', k.root).insertAdjacentHTML('beforeend', m('<b>Ownflow notetaker</b>I take notes for Alex. Reply “ok” to let me start.')));
      k.at(e + 1300, () => $('.meet', k.root).insertAdjacentHTML('beforeend', m('<b>Mira</b>ok')));
      k.view(1, e - 400); 
    } },
  { id: 'next_steps', tab: 'Next steps', ms: 11000, text: 'The meeting becomes a short summary and three next steps. One opens an email draft, another a calendar event. Nothing is sent without approval.',
    html: () => side('note')
      + pane(0, i('note') + 'Pilot kickoff', '<div class="in sum"><div class="ti">Pilot kickoff</div><div class="chips">' + chip(i('wave'), 'Summary') + '<span class="chip" style="background:none">' + i('note') + 'Transcript</span>' + '</div><h5 style="margin-top:0">What we agreed</h5><ul><li>Start with five teams and read-only access.</li><li>Leo checks the link on a phone before anyone gets it.</li><li>Pause if anyone can change a file.</li><li>Collect feedback at Friday’s review.</li></ul><h5>Next steps</h5><div class="nr a n1">' + '<span class="ic" style="width:20px;height:20px">' + gmail + '</span>' + '<em>Send five invitations</em><small>Draft ready</small></div><div class="nr a n2">' + i('cal') + '<em>Friday review with Mira and Leo</em><small>18:00</small></div><div class="nr a n3">' + i('phone') + '<em>Leo tests the link on a phone</em><small>Tomorrow</small></div><h5>My notes</h5><p style="color:#a9a9a5">Ask Nina which room has the large screen. Bring printed floor plans.</p>' + ask('Ask about this meeting') + '</div>')
      + split('1.35fr 1fr',
        sub(mailIcon + "Draft in Gmail", '<div class="gmail"><div><p>To <b>Mira, Leo and three others</b></p><p>Subject <b>Your invitation to the pilot</b></p><div class="bd"><span class="ml"></span></div><div class="ft"><i>Send</i>' + "You send it. Ownflow only drafts." + '</div></div></div>'),
        sub(s('googlecalendar') + 'Calendar', '<div class="gcal"><div class="dy">Friday</div><div class="hr"><time>16:00</time><div><span class="eb o">Print the floor plans</span></div></div><div class="hr"><time>17:00</time><div></div></div><div class="hr"><time>18:00</time><div><span class="eb a ev1">Friday review<br>Mira, Leo and you</span></div></div><div class="hr"><time>19:00</time><div></div></div></div>'), 'one')
      + stat('Nothing is sent without you', '', 'AI with your account') + ptr,
    run: k => {
      k.view(0, 0); k.show('.n1', 300); k.show('.n2', 600); k.show('.n3', 900);
      k.move('.n1', 1300, .6, .5); k.tap(2100); k.cls('.n1', 'on2', 2150); k.view(1, 2500);
      k.type('.ml', mail, 2500, 3000);
      k.move('.n2', 5700, .6, .5); k.tap(6500); k.cls('.n1', 'on2', 6550, false); k.cls('.n2', 'on2', 6550); k.show('.ev1', 6900);
      k.move('.ft i', 8100, .55, .6);
    } },
  { id: 'ask_notes', tab: 'Ask your notes', ms: 10500, text: 'Ownflow answers a question from past meetings and shows the line it came from. Claude reads the same meeting and writes a checklist.',
    html: () => side('Ask')
      + pane(0, i('chat') + 'Ask', '<div class="in"><div class="qb a q1">What did I promise this week?</div><div class="ev a q2" style="margin-top:18px">' + i('note') + 'Read 3 meetings</div><div class="a q3"><p style="margin-bottom:9px">Two things are still open:</p><p><b>Five invitations</b>, before lunch today, once Leo confirms the link.</p></div><p class="a q4" style="margin-top:8px"><b>A printed floor plan</b> for Nina on Friday.</p><div class="src a q5"><span class="chip c1">' + i('wave') + 'Pilot kickoff 00:16</span><span class="chip">' + i('note') + 'Reply to Nina</span></div><div class="qt a q6"><b>Pilot kickoff, 00:13 to 00:26</b>Mira: Five sounds good. Can you reach out?<br>You: <mark>I’ll send the invitations today.</mark><br>Leo: I’ll check the link on a phone first.</div><div class="qb a q7" style="margin-top:18px">And what did we say about Friday?</div><p class="a q8" style="margin-top:14px">You meet at six to look at the feedback. If anyone can change a file before then, the pilot pauses.</p>' + ask('Ask a follow-up') + '</div>')
      + pane(1, img('claude') + 'Claude', '<div class="cl"><div class="q a r1">Turn my promises from Pilot kickoff into a checklist</div><div class="t a r2"><span>' + img('own') + 'Read “Pilot kickoff” from Ownflow</span><small>Notes and transcript, read-only</small></div><div class="an a r3">Here is what you agreed to:</div><div class="an" style="margin-top:8px"><label class="a r4"><i></i>Wait for Leo’s phone test</label><label class="a r5"><i></i>Send five invitations before lunch</label><label class="a r6"><i></i>Bring questions to Friday’s review</label></div><div class="an a r7">The first one decides the rest. If the link asks people to sign in twice, Leo tells you, and the invitations wait.</div>' + ask('Reply to Claude') + '</div>')
      + stat("Claude can read 3 meetings", 'Read-only, every read is logged', 'AI with your account') + ptr,
    run: k => {
      k.view(0, 0); [300, 1100, 1800, 2500, 3100].forEach((t, n) => k.show('.q' + (n + 1), t));
      k.move('.c1', 3700, .6, .6); k.tap(4500); k.show('.q6', 4600); k.at(6100, () => { if (!narrow()) $('.q7', k.root).classList.add('on') }); k.at(7100, () => { if (!narrow()) $('.q8', k.root).classList.add('on') });
      k.view(1, 6300); [900, 2100, 3400, 4200, 5000, 5800, 7000].forEach((t, n) => k.show('.r' + (n + 1), narrow() ? 6400 + t / 3 : t));
    } },
  { id: 'iphone', tab: 'On your iPhone', ms: 10000, phone: 1, text: 'The Ownflow keyboard on iPhone. A tap on Dictate, one spoken sentence, and the reply is in the message field.' },
];

/* ---------- the phone ---------- */
const REPLY = 'Yes, the doors open at seven. I’ll send the invites.';
const press = (k, x, ms) => { k.cls(x, 'dn', ms); k.cls(x, 'dn', ms + 170, false) };
const keyboard = t0 => k => {
  k.put('.fl', '', 0); press(k, '.dc', t0); k.cls('.kb', 'on', t0 + 200); k.put('.dc em', 'Done', t0 + 200);
  k.type('.fl', REPLY, t0 + 800, 2700); press(k, '.dc', t0 + 4000); k.cls('.kb', 'on', t0 + 4150, false); k.put('.dc em', 'Dictate', t0 + 4150);
  k.put('.fl', '', t0 + 5700); k.show('.bu.new', t0 + 5700);
};
const library = k => {
  press(k, '.plus', 900); k.cls('.sess', 'on', 1100);
  k.type('.tw', 'Move the front desk to the left wall. The courtyard door stays open during the workshop, and the large table goes under the window.', 1900, 4200);
  for (let n = 1; n < 7; n++) k.put('.tmr', '00:0' + n, 1300 + n * 850);
  k.cls('.sess', 'on', 6900, false); k.show('.nt.new', 7200);
};

/* ---------- the tab strip ---------- */
const stageEl = $('#stage'), app = $('#app1'), hero = $('.ph', stageEl), heroHtml = hero.innerHTML, bag = [], tabsEl = $('#tabs'), list = $('[role=tablist]', tabsEl), pp = $('#pp');
let cur = 0, auto = !still, seen = still, next;
$('#panel').setAttribute('role', 'tabpanel');
list.innerHTML = SCENES.map((x, n) => '<button type="button" role="tab" id="tab' + n + '" aria-controls="panel" data-cta-id="home-app_demo_tab_' + x.id + '">' + x.tab + '</button>').join('');
const tabs = $$('[role=tab]', list);
function pick(n, done = still) {
  stop(bag); clearTimeout(next); const was = cur, x = SCENES[n], base = SCENES[x.phone ? 0 : n]; cur = n;
  tabs.forEach((b, k) => { b.setAttribute('aria-selected', k === n); b.tabIndex = k === n ? 0 : -1 });
  $('#panel').setAttribute('aria-labelledby', 'tab' + n); $('#scene_text').textContent = x.text; tabsEl.style.setProperty('--ms', x.ms + 'ms');
  if (list.scrollTo) list.scrollTo({ left: tabs[n].offsetLeft - 60, behavior: still ? 'auto' : 'smooth' });
  stageEl.classList.toggle('bk', !!SCENES[was].phone && !x.phone && !done); stageEl.classList.toggle('pp', !!x.phone);
  app.innerHTML = base.html(); hero.innerHTML = heroHtml;
  play(app, base.run, bag, done || !!x.phone);
  if (x.phone) play(hero, keyboard(1700), bag, done);
  if (auto && !done) next = setTimeout(() => pick((n + 1) % SCENES.length), x.ms);
}
function setAuto(on, hold) {
  auto = on; paused = !!hold; html.classList.toggle('paused', paused); tabsEl.classList.toggle('off', !on);
  pp.innerHTML = i(on ? 'pause' : 'play'); pp.setAttribute('aria-label', on ? 'Pause all animations' : 'Play the examples'); clearTimeout(next);
}
tabs.forEach((b, n) => {
  b.onclick = () => { setAuto(false); pick(n) };
  b.onkeydown = e => { const to = { ArrowRight: (n + 1) % 6, ArrowLeft: (n + 5) % 6, Home: 0, End: 5 }[e.key]; if (to === undefined) return; e.preventDefault(); setAuto(false); pick(to); tabs[to].focus() };
});
pp.onclick = () => { if (auto) { setAuto(false, true); pick(cur, true) } else { setAuto(true); pick(cur, false) } };
setAuto(auto); pick(cur, true);
if (still) pp.hidden = true;
else new IntersectionObserver(([e]) => { if (e.isIntersecting === seen) return; seen = e.isIntersecting; if (!auto) return; if (seen) pick(cur); else { stop(bag); clearTimeout(next) } }, { rootMargin: '-60px' }).observe(stageEl);

/* ---------- the second window: a day in Ownflow ---------- */
const day = $('#app2'), ev = (n, icon, text) => '<div class="ev a e' + n + '">' + icon + '<span>' + text + '</span></div>', need = (dot, text, time, cls = '') => '<div class="nr ' + cls + '"' + (dot === 'done' ? ' style="color:#a9a9a5"' : '') + '><span class="dot ' + ({ now: 'h', wait: 'y' }[dot] || '') + '"></span><em>' + text + '</em><small>' + time + '</small></div>';
const tool = (icon, text, note) => '<div class="nr">' + icon + '<em>' + text + '</em><small>' + note + '</small></div>';
day.innerHTML = side('Home')
  + pane(0, i('home') + 'Friday, December 18', '<div class="in lg">' + ev(1, s('googlecalendar'), 'Calendar: <b>Pilot kickoff</b> at 10:00') + ev(2, s('googlemeet'), "Google Meet started. You chose <b>On this Mac</b>")
    + '<p class="a e3">' + "24 minutes with Mira and Leo. The transcript is on your Mac, with who said what." + '</p>' + ev(4, i('spark'), 'Wrote the summary')
    + '<p class="a e4">You agreed to start with five teams and read-only access. Leo checks the link on a phone before anyone gets an invitation.</p>'
    + ev(5, s('gmail'), 'Drafted <span class="chip">Invitation to the pilot</span>') + ev(6, s('googlecalendar'), 'Prepared <span class="chip">Friday review, 18:00</span>') + ev(7, s('claude'), 'Claude read <span class="chip">Pilot kickoff</span>')
    + '<p class="a e8" style="margin-top:4px">Two things need you before lunch.</p><div class="okc a e8"><b>Invitation to the pilot</b><p>To Mira, Leo and three others</p><div><span>Review</span><span>Later</span></div></div>' + ask('Ask about your day') + '</div>')
  + pane(1, i('bell') + 'Needs you<span class="r">2</span>', '<div class="in need"><h6>Needs you</h6>' + need('now', 'Send five invitations', 'Draft in Gmail', 'on') + need('now', 'Confirm Friday at six', 'Calendar') + '<h6>Waiting</h6>' + need('wait', 'Leo tests the link on a phone', 'Today') + need('wait', 'Nina picks a room', 'Tomorrow')
    + '<h6>Done</h6>' + need('done', 'Reply to Nina about the floor plan', '8:40') + need('done', 'Choose the larger room', 'Yesterday') + need('done', 'Send Dana the interview notes', 'Friday')
    + '<h6>Connected</h6>' + tool(s('googlecalendar'), 'Calendar', 'Selected events') + tool(s('gmail'), 'Gmail', 'Drafts only') + tool(s('claude'), 'Claude', "3 meetings, read-only") + tool(s('cursor'), 'Cursor', 'Read-only') + '</div>')
  + stat("Transcribed on this Mac", '', 'Summaries and drafts use your account');

/* ---------- connector lines ---------- */
const con = $('#con'), NODES = CONNECTORS;
con.innerHTML = '<svg></svg>' + NODES.map(n => '<div data-n="' + n + '">' + (n === 'mail' ? i('mail') : s(n)) + '</div>').join('');
function wires() {
  const cx = con.offsetWidth / 2, h = con.offsetHeight;
  $('svg', con).innerHTML = $$(':scope>div', con).filter(e => e.offsetWidth).map(e => {
    const x = e.offsetLeft + 23, p = 'M' + x + ' 46C' + x + ' ' + h * .82 + ' ' + cx + ' ' + h * .5 + ' ' + cx + ' ' + h;
    return '<path d="' + p + '"/><path class="g" data-n="' + e.dataset.n + '" d="' + p + '"/>';
  }).join('');
}
wires(); addEventListener('resize', wires);
function pulse(n) {
  const g = $('path.g[data-n=' + n + ']', con), b = $('div[data-n=' + n + ']', con); if (!g || !b) return;
  g.classList.remove('run'); g.getBoundingClientRect(); g.classList.add('run'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 900);
}
const dayRun = k => {
  const w = 'gmail';
  [['googlecalendar', 1], ['googlemeet', 2], [0, 3], [0, 4], [w, 5], ['googlecalendar', 6], ['claude', 7], [0, 8]].forEach(([n, e], j) => { const t = 300 + j * 750; if (n && !still) k.at(t, () => pulse(n)); k.show('.e' + e, t + (n ? 650 : 100)) });
};
if (still) play(day, dayRun, [], true);
else {
  let ran = false, on = false, n = 0;
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !ran) { ran = Date.now(); play(day, dayRun, [], paused) } }, { threshold: .4 }).observe(con);
  setInterval(() => { if (on && !paused && !document.hidden && Date.now() - ran > 7500) pulse(NODES[n = (n + 3) % NODES.length]) }, 1300);
}

/* ---------- the iPhone section ---------- */
const hold = $('#hold'), phones = $$('.ph', hold), first = phones.map(p => p.innerHTML), sw = $$('#sw [aria-pressed]'), pz = $('#pz'), pbag = [], DEMOS = [[library, 8600], [keyboard(900), 7600]];
let running = false;
const label = () => { pz.innerHTML = i(running ? 'pause' : 'play'); pz.setAttribute('aria-label', running ? 'Pause the iPhone example' : 'Play the iPhone example') };
let shown = 0;
function phone(n, chain, done = still) {
  stop(pbag); shown = n; hold.classList.toggle('b', !!n); sw.forEach((b, k) => b.setAttribute('aria-pressed', k === n)); phones.forEach((p, k) => { p.innerHTML = first[k] });
  running = !done; label(); play(phones[n], DEMOS[n][0], pbag, done);
  if (!done) pbag.push(setTimeout(() => { if (chain && !n) phone(1); else { running = false; label() } }, DEMOS[n][1]));
}
sw.forEach((b, n) => { b.onclick = () => phone(n) });
pz.onclick = () => phone(shown, true, running);
phone(shown, false, true);
if (still) pz.hidden = true;
else { let ran = false; new IntersectionObserver(([e]) => { if (e.isIntersecting && !ran && !paused) { ran = true; phone(0, true) } }, { threshold: .45 }).observe(hold) }

/* ---------- small cards appear once ---------- */
const cards = $$('[data-in]');
if (still) cards.forEach(e => e.classList.add('in'));
else { const o = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target) } }), { threshold: .35 }); cards.forEach(e => o.observe(e)) }
$$('.menu a').forEach(a => { a.onclick = () => { $('.menu').open = false } });

/* ---------- footer: a voice drawn in pixels ---------- */
const cv = $('#wv'), x = cv.getContext('2d');
function wave(t) {
  const w = cv.width = cv.offsetWidth, h = cv.height = cv.offsetHeight, p = 7;
  for (let a = 0; a < w; a += p) {
    const u = a / w, e = Math.pow(Math.sin(u * Math.PI * 5 + .6), 2) * .7 + .3, v = Math.abs(Math.sin(a * .021 + t * .7) * Math.sin(a * .0083 - t * .4)), n = Math.round(e * v * h / p * .92);
    for (let k = 0; k < n; k++) { x.fillStyle = 'rgba(240,200,140,' + (.62 * (1 - k / n) + .05) + ')'; x.fillRect(a, h - (k + 1) * p, p - 2, p - 2) }
  }
}
wave(2);
if (!still) { let on = false, l = 0; new IntersectionObserver(([e]) => { on = e.isIntersecting }).observe(cv); (function f(t) { if (on && !paused && t - l > 70) { l = t; wave(2 + t / 1000) } requestAnimationFrame(f) })(0) }
