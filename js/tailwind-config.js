    tailwind.config = {
      theme: {
        extend: {
          colors: {
            ivory: 'rgb(var(--theme-ivory) / <alpha-value>)',
            navy: 'rgb(var(--theme-navy) / <alpha-value>)',
            terracotta: 'rgb(var(--theme-terracotta) / <alpha-value>)',
            terracottaLight: 'rgb(var(--theme-terracottaLight) / <alpha-value>)',
            sage: 'rgb(var(--theme-sage) / <alpha-value>)',
            sageLight: 'rgb(var(--theme-sageLight) / <alpha-value>)'
          },
          fontFamily: {
            sans: ['Pretendard Variable', 'Pretendard', 'SUITE', 'Inter', 'Noto Sans KR', '-apple-system', 'sans-serif'],
            serif: ['Pretendard Variable', 'Pretendard', 'SUITE', 'Inter', 'Noto Sans KR', '-apple-system', 'sans-serif']
          }
        }
      }
    };
