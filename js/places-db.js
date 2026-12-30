    const sessionPlacesDbCache = new Map();
    const sessionDomesticDbCache = new Map();

    function canUsePlacesDb(key, mode) {
      // The Worker independently authenticates the user and enforces its quota.
      return mode !== 'domestic' && isProxyMode() && !!proxyStatus.hasPlacesKey &&
        (isProxyKey(key) || !!getValidGoogleAuthToken());
    }

    function canUseDomesticDb(key, mode) {
      return isProxyMode() && mode === 'domestic' && !!proxyStatus.hasDomesticDb;
    }

    function buildPlacesLocationQuery(destination, place) {
      const d = String(destination || '').trim();
      const p = String(place || '').trim();
      if (!p) return d;
      if (!d) return p;
      const dn = normalizeGroundKey(d), pn = normalizeGroundKey(p);
      if (pn && dn && (pn.includes(dn) || dn.includes(pn))) return p;
      return `${d} ${p}`;
    }


    // =========================================================================
    // 0b-2. 음식 취향(Step 4 지정 음식 · Step 5 선호/제외) & 인기도순(Pro SKU) 쿼리 빌더
    // =========================================================================
    const CUISINE_DEFS = [
      { key: 'korean', label: '한식', googleType: 'korean_restaurant', isExactType: true, en: 'Korean restaurant', re: /한식|한정식|한국\s*음식|한국\s*식당|korean/i },
      { key: 'korean_dish', label: '한식', googleType: 'korean_restaurant', isExactType: false, en: 'Korean restaurant', re: /삼겹살|불고기|갈비|비빔밥|김치찌개|된장찌개|부대찌개|순두부|국밥|설렁탕|곰탕|냉면|떡볶이|분식|김밥|한우|보쌈|족발|닭갈비|삼계탕|감자탕|곱창|막창|막국수|칼국수|수제비|백반|쌈밥|게장/i },
      { key: 'sushi', label: '스시', googleType: 'sushi_restaurant', isExactType: true, en: 'sushi restaurant', re: /스시|초밥|오마카세|회전초밥|카이센동|해산물덮밥|sushi/i },
      { key: 'ramen', label: '라멘', googleType: 'ramen_restaurant', isExactType: true, en: 'ramen restaurant', re: /라멘|라면|츠케멘|ramen/i },
      { key: 'yakiniku', label: '야키니쿠', googleType: 'barbecue_restaurant', isExactType: false, en: 'yakiniku BBQ', re: /야키니쿠|야끼니쿠|와규|규탄|호르몬|yakiniku/i },
      { key: 'bbq', label: '바베큐', googleType: 'barbecue_restaurant', isExactType: true, en: 'BBQ restaurant', re: /바베큐|바비큐|bbq|고깃집|숯불구이|화로구이/i },
      { key: 'steak', label: '스테이크', googleType: 'steak_house', isExactType: true, en: 'steakhouse', re: /스테이크|함바그|햄버그|steak|hamburg/i },
      { key: 'jp_dish', label: '일식', googleType: 'japanese_restaurant', isExactType: false, en: 'Japanese restaurant', re: /모츠나베|우동|소바|돈카츠|돈가스|텐동|규카츠|장어덮밥|우나기|장어|야키토리|오코노미야키|몬자야키|샤브샤브|스키야키|이자카야|카레|가정식|덮밥|돈부리/i },
      { key: 'japanese', label: '일식', googleType: 'japanese_restaurant', isExactType: true, en: 'Japanese restaurant', re: /일식|일본\s*요리|일본\s*가정식|japanese/i },
      { key: 'seafood', label: '해산물', googleType: 'seafood_restaurant', isExactType: true, en: 'seafood restaurant', re: /해산물|해물|횟집|물회|대게|킹크랩|랍스터|조개구이|생선구이|굴|회\s*먹|활어회|seafood/i },
      { key: 'vn_dish', label: '베트남음식', googleType: 'vietnamese_restaurant', isExactType: false, en: 'Vietnamese restaurant', re: /쌀국수|포\b|분짜|반미|반쎄오|월남쌈|pho|bun\s*cha|banh\s*mi/i },
      { key: 'vietnamese', label: '베트남음식', googleType: 'vietnamese_restaurant', isExactType: true, en: 'Vietnamese restaurant', re: /베트남|로컬\s*국수|vietnamese/i },
      { key: 'thai', label: '태국음식', googleType: 'thai_restaurant', isExactType: true, en: 'Thai restaurant', re: /태국|타이|팟타이|똠얌|푸팟퐁커리|thai/i },
      { key: 'chinese_dish', label: '중식', googleType: 'chinese_restaurant', isExactType: false, en: 'Chinese restaurant', re: /딤섬|마라탕|마라샹궈|훠궈|짜장면|짬뽕|탕수육|양꼬치|우육면|샤오롱바오|만두|dim\s*sum/i },
      { key: 'chinese', label: '중식', googleType: 'chinese_restaurant', isExactType: true, en: 'Chinese restaurant', re: /중식|중국\s*요리|중국집|chinese/i },
      { key: 'pizza', label: '피자', googleType: 'pizza_restaurant', isExactType: true, en: 'pizza restaurant', re: /피자|화덕피자|pizza/i },
      { key: 'italian', label: '이탈리안', googleType: 'italian_restaurant', isExactType: true, en: 'Italian restaurant', re: /이탈리아|이탈리안|파스타|리조또|뇨끼|italian|pasta/i },
      { key: 'french', label: '프렌치', googleType: 'french_restaurant', isExactType: true, en: 'French restaurant', re: /프랑스|프렌치|비스트로|부르기뇽|french/i },
      { key: 'swiss_fondue', label: '퐁듀', googleType: 'restaurant', isExactType: false, en: 'cheese fondue restaurant', re: /퐁듀|라클렛|뢰스티|슈니첼|학센|fondue|raclette/i },
      { key: 'spanish', label: '스페인음식', googleType: 'spanish_restaurant', isExactType: true, en: 'Spanish tapas restaurant', re: /스페인|타파스|빠에야|하몽|감바스|tapas|paella/i },
      { key: 'mexican', label: '멕시코음식', googleType: 'mexican_restaurant', isExactType: true, en: 'Mexican restaurant', re: /멕시코|멕시칸|타코|부리또|퀘사디아|mexican|taco/i },
      { key: 'indian', label: '인도음식', googleType: 'indian_restaurant', isExactType: true, en: 'Indian restaurant', re: /인도|탄두리|난\b|커리|indian/i },
      { key: 'burger', label: '버거', googleType: 'hamburger_restaurant', isExactType: true, en: 'burger restaurant', re: /버거|햄버거|수제버거|burger/i },
      { key: 'brunch', label: '브런치', googleType: 'brunch_restaurant', isExactType: true, en: 'brunch restaurant', re: /브런치|팬케이크|에그베네딕트|오믈렛|brunch/i },
      { key: 'vegan', label: '채식', googleType: 'vegan_restaurant', isExactType: true, en: 'vegetarian vegan restaurant', re: /비건|채식|샐러드|포케|vegan|vegetarian/i },
      { key: 'bakery', label: '베이커리', googleType: 'bakery', isExactType: true, en: 'bakery cafe', isCafe: true, re: /베이커리|빵집|크루아상|도넛|소금빵|바게트|bakery|donut/i },
      { key: 'dessert', label: '디저트', googleType: 'dessert_shop', isExactType: false, en: 'dessert cafe', isCafe: true, re: /말차|녹차|젤라또|아이스크림|푸딩|케이크|롤케이크|빙수|와플|에그타르트|타르트|마카롱|gelato|matcha|pudding/i }
    ];

    const AVOID_RULES = [
      { trigger: /갑각류|새우|게\b|대게|크랩|랍스터|가재|조개|어패류/i, googleExcludeTypes: ['seafood_restaurant'], pattern: /새우|게장|대게|킹크랩|랍스터|크랩|꽃게|홍게|조개|굴|해물|해산물|가재|crab|shrimp|prawn|lobster|oyster|shellfish|seafood|갑각류/i },
      { trigger: /해산물|해물|생선|회\b|날것|날생선|어류|스시|초밥/i, googleExcludeTypes: ['seafood_restaurant', 'sushi_restaurant'], pattern: /횟집|활어|물회|해물|해산물|수산|초밥|스시|오마카세|카이센동|생선|조개|굴|장어|seafood|sushi|sashimi|fish|oyster/i },
      { trigger: /매운|맵|고추|마라|불닭|얼큰/i, googleExcludeTypes: [], pattern: /마라탕|마라샹궈|마라|불닭|엽기|매운|신전|쭈꾸미|닭발|아구찜|해물찜|짬뽕|spicy|mala|hot\s*pot|chili/i },
      { trigger: /돼지|돈육|삼겹|돈카츠|돈가스/i, googleExcludeTypes: [], pattern: /삼겹살|돈카츠|돈가스|족발|보쌈|순대|돼지|제육|감자탕|부대찌개|항정살|목살|pork|tonkatsu|ramen/i },
      { trigger: /소고기|쇠고기|한우|와규|스테이크/i, googleExcludeTypes: ['steak_house'], pattern: /한우|소고기|스테이크|와규|규카츠|규탄|야키니쿠|야끼니쿠|설렁탕|곰탕|갈비|beef|steak|wagyu|yakiniku/i },
      { trigger: /닭|치킨|가금류/i, googleExcludeTypes: [], pattern: /치킨|통닭|닭갈비|삼계탕|백숙|야키토리|닭발|찜닭|chicken|yakitori/i },
      { trigger: /육류|고기|비건|채식/i, googleExcludeTypes: ['steak_house', 'barbecue_restaurant'], pattern: /고깃집|삼겹살|갈비|한우|소고기|스테이크|야키니쿠|야끼니쿠|바베큐|돈카츠|치킨|정육|steak|bbq|barbecue|yakiniku|butcher|grill/i },
      { trigger: /술|주점|이자카야|포차|호프|노키즈/i, googleExcludeTypes: ['bar', 'pub', 'night_club'], pattern: /술집|호프|포차|주점|와인바|칵테일|이자카야|펍|bar\b|pub\b|izakaya|night_club/i },
      { trigger: /패스트푸드|햄버거|버거/i, googleExcludeTypes: ['fast_food_restaurant', 'hamburger_restaurant'], pattern: /맥도날드|버거킹|롯데리아|kfc|버거|햄버거|패스트푸드|burger|fast_food/i },
      { trigger: /밀가루|글루텐|면\b|빵/i, googleExcludeTypes: ['bakery', 'pizza_restaurant', 'ramen_restaurant'], pattern: /베이커리|빵집|피자|파스타|라멘|우동|소바|국수|냉면|칼국수|짜장|짬뽕|bakery|pizza|pasta|ramen|udon|noodle/i },
      { trigger: /유제품|치즈|우유|버터/i, googleExcludeTypes: ['ice_cream_shop'], pattern: /치즈|퐁듀|피자|아이스크림|젤라또|라클렛|cheese|fondue|gelato|ice_cream/i },
      { trigger: /고수|향신료|마라|커리/i, googleExcludeTypes: [], pattern: /고수|마라|향라|coriander|cilantro/i },
      { trigger: /견과|땅콩|호두|아몬드/i, googleExcludeTypes: [], pattern: /땅콩|호두|아몬드|견과|peanut|nut/i }
    ];

    function parseFoodTerms(raw) {
      return String(raw || '')
        .split(/[,/·•;\n]+|\s+(?:및|또는|하고)\s+/)
        .map(s => s.replace(/\s*(?:위주|중심|종류|음식점|맛집|식당|먹기|먹고\s*싶음|선호|제외|주의|알레르기|불가|금지|안\s*됨|빼고)\s*/g, ' ').replace(/\s+/g, ' ').trim())
        .filter(s => s.length >= 2 && !/^(없음|없어요|무관|상관없음|아무거나|현지\s*대표|일반)$/i.test(s));
    }

    function resolveCuisineDef(term) {
      const s = String(term || '').trim();
      if (!s) return null;
      for (const def of CUISINE_DEFS) {
        if (def.re.test(s)) return def;
      }
      return null;
    }

    function extractCuisineFromText(text) {
      const s = String(text || '').trim();
      if (!s) return null;
      for (const def of CUISINE_DEFS) {
        const m = s.match(def.re);
        if (m) {
          const matchedWord = m[0].trim();
          return { keyword: matchedWord, def, isCafe: !!def.isCafe };
        }
      }
      return null;
    }

    function extractAnchorFoodRequests(p) {
      if (!p || p.autoAiAll || !Array.isArray(p.anchors) || !p.anchors.length) return [];
      const out = [];
      for (const a of p.anchors) {
        if (!a || a.place === '[AI 추천]') continue;
        const found = extractCuisineFromText(a.activity) || extractCuisineFromText(a.place);
        if (found) {
          out.push({
            date: String(a.date || '').trim(),
            timeSlot: String(a.timeSlot || '').trim(),
            place: String(a.place || '').trim(),
            activity: String(a.activity || '').trim(),
            cuisine: found.keyword,
            isCafe: found.isCafe
          });
        }
      }
      return out;
    }

    function timeSlotMatchesEvent(anchorSlot, evTime, evTitle, evBadge) {
      if(/^\d\d:\d\d$/.test(anchorSlot))return parseMinutesSafe(anchorSlot)===parseMinutesSafe(parseEventTimePair(evTime).start);
      if (!anchorSlot || anchorSlot === '시간 무관' || anchorSlot === '종일') return true;
      const label = [evTitle, evBadge].join(' ');
      if (anchorSlot === '아침' && /아침|조식|브런치/.test(label)) return true;
      if (anchorSlot === '점심' && /점심|중식|런치|브런치/.test(label)) return true;
      if (anchorSlot === '저녁' && /저녁|석식|디너/.test(label)) return true;
      const hm = String(evTime || '').match(/(\d{1,2})\s*:/);
      if (!hm) return false;
      const h = Number(hm[1]);
      if (anchorSlot === '새벽') return h >= 4 && h < 7;
      if (anchorSlot === '아침') return h >= 6 && h < 10;
      if (anchorSlot === '오전') return h >= 9 && h < 12;
      if (anchorSlot === '점심') return h >= 11 && h <= 14;
      if (anchorSlot === '오후') return h >= 14 && h < 18;
      if (anchorSlot === '저녁') return h >= 17 && h <= 21;
      if (anchorSlot === '심야' || anchorSlot === '야간') return h >= 21 || h < 4;
      return false;
    }

    function resolveSlotCuisineMeta(data, dayIndex, ev, p) {
      const reqs = extractAnchorFoodRequests(p);
      const startMs = p?.startDate ? Date.parse(p.startDate + 'T00:00:00Z') : NaN;
      const dayIso = !Number.isNaN(startMs) ? new Date(startMs + dayIndex * 86400000).toISOString().slice(0, 10) : '';
      const evLocKey = normalizeGroundKey([ev?.basePoint, ev?.areaName, ev?.title].filter(Boolean).join(' '));
      const explicit=placeText(ev?.mustCuisine||'');
      const label=normalizeGroundKey(ev?.title||'');
      const candidates=[];
      for (const req of reqs) {
        if (req.date && req.date!==dayIso) continue;
        const point=normalizeGroundKey(req.place);
        const near=!!point && !!evLocKey && (evLocKey.includes(point)||point.includes(evLocKey));
        const timed=!!req.timeSlot&&!['종일','시간 무관'].includes(req.timeSlot);
        const named=label.includes(normalizeGroundKey(req.cuisine));
        if (timed&&!timeSlotMatchesEvent(req.timeSlot,ev?.time,ev?.title,ev?.badge)) continue;
        if (point&&!near&&!named) continue;
        // A flexible request must not lock every meal at the same hub.
        if (!timed&&!named) continue;
        const score=(timed?8:0)+(near?4:0)+(named?2:0)+(req.date?1:0);
        candidates.push({...req,score});
      }
      candidates.sort((a,b)=>b.score-a.score);
      const best=candidates[0];
      if(best&&!candidates.some(c=>c.score===best.score&&c.cuisine!==best.cuisine)){
        return {cuisine:best.cuisine,strict:true,source:'user'};
      }
      if(explicit&&explicit.length<=24&&!/^(없음|미정|현지식|로컬|맛집|식당|카페|일반)$/i.test(explicit)){
        return {cuisine:explicit,strict:false,source:'ai'};
      }
      return { cuisine: '', strict: false, source: '' };
    }

    function resolveSlotMustCuisine(data, dayIndex, ev, p) {
      return resolveSlotCuisineMeta(data, dayIndex, ev, p).cuisine;
    }

    function getAvoidGoogleTypes(foodAvoid, includeChildSafe = false) {
      const set = new Set();
      if (includeChildSafe) { set.add('bar'); set.add('night_club'); }
      const raw = String(foodAvoid || '').trim();
      if (raw) {
        for (const rule of AVOID_RULES) {
          if (rule.trigger.test(raw)) {
            for (const t of rule.googleExcludeTypes) set.add(t);
          }
        }
      }
      return [...set];
    }

    function excludedDining(place,p,category){
      if(!p?.foodAvoid||!place||place.manualPlace)return false;
      const cat=category||place.catHint||place.tag;
      return (['food','cafe','bar'].includes(cat)||/식당|음식점|카페|디저트|간식|베이커리|주점|펍/.test(cat||'')||
        ['FD6','CE7','tour_39'].includes(place.primaryType)) && matchesFoodAvoid(place,p.foodAvoid);
    }

    function matchesFoodAvoid(place, foodAvoid) {
      const raw = String(foodAvoid || '').trim();
      if (!raw || !place) return false;
      const haystack = [place.name, place.localName, place.typeLabel, place.primaryType, place.dbPrimaryType, place.cuisine, place.desc].filter(Boolean).join(' ');
      if (!haystack) return false;
      for (const rule of AVOID_RULES) {
        if (rule.trigger.test(raw) && rule.pattern.test(haystack)) return true;
      }
      const terms = parseFoodTerms(raw);
      for (const t of terms) {
        if (t.length >= 2 && !/매운|맵|고수|향신료/.test(t)) {
          const normT = normalizeGroundKey(t);
          const normH = normalizeGroundKey(haystack);
          if (normT.length >= 2 && normH.includes(normT)) return true;
        }
      }
      return false;
    }

    function findCoordsForLocation(data, rawLoc, dayObj = null) {
      const targetKey = normalizeGroundKey(rawLoc);
      const valid = s => s && typeof s.lat === 'number' && typeof s.lng === 'number' && Number.isFinite(s.lat) && Number.isFinite(s.lng) && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180 && !(s.lat === 0 && s.lng === 0);
      const searchStops = (stops) => {
        if (!Array.isArray(stops) || !stops.length) return null;
        if (targetKey) {
          for (const st of stops) {
            if (!valid(st)) continue;
            const sk = normalizeGroundKey(st.name);
            if (sk && (sk === targetKey || sk.includes(targetKey) || targetKey.includes(sk))) {
              return { lat: st.lat, lng: st.lng };
            }
          }
        }
        return null;
      };
      if (dayObj) {
        const hit = searchStops(dayObj.mapStops);
        if (hit) return hit;
      }
      for (const d of data?.timelineDays || []) {
        const hit = searchStops(d.mapStops);
        if (hit) return hit;
      }
      return null;
    }

    const DINING_STYLE_LABELS = {
      trendy: '요즘 뜨는 핫플·감성',
      local: '검증된 노포·로컬 정통',
      family: '아이·부모님 편한 곳'
    };

    function resolveDiningStyles(p) {
      const explicit = Array.isArray(p?.foodStyles)
        ? [...new Set(p.foodStyles.map(s => String(s || '').trim().toLowerCase()).filter(s => Object.hasOwn(DINING_STYLE_LABELS, s)))]
        : [];
      const styles = explicit.slice();
      if (!styles.length) {
        const themes = Array.isArray(p?.themes) ? p.themes.join(' ') : String(p?.themes || '');
        const hasFamily = !!(p?.guests?.infant > 0 || p?.guests?.child > 0 || /영유아\s*[1-9]|아동\s*[1-9]/.test(p?.guestText || '') || /아이와|효도/.test(themes));
        if (hasFamily) styles.push('family');
        styles.push('trendy');
      }
      const labels = styles.map(s => DINING_STYLE_LABELS[s]).filter(Boolean);
      const hints = [];
      if (styles.includes('trendy')) hints.push('한국인 여행객·SNS에서 인기 높은 트렌디 감성 카페·요즘 뜨는 핫플 로컬 맛집 우선');
      if (styles.includes('local')) hints.push('현지인이 오래 찾고 검증된 노포·지역 대표 정통 로컬 맛집과 특색 있는 로스터리·베이커리 우선');
      if (styles.includes('family')) hints.push('아이·유모차·어르신 동반이 편한 쾌적한 좌석·순한 메뉴·접근성 좋은 식당과 편안한 카페 우선');
      return { styles, explicit, labels, promptHint: hints.join(' / ') };
    }

    function overseasDiningStyleKeyword(catKey, diningStyles = []) {
      const st = Array.isArray(diningStyles) ? diningStyles : [];
      if(st.length>1&&['food','cafe'].includes(catKey)){
        const words=catKey==='food'?{trendy:'인기',local:'현지인',family:'가족 식사'}:{trendy:'감성',local:'로스터리',family:'가족'};
        return [...new Set(st.map(k=>words[k]).filter(Boolean)),catKey==='food'?'맛집':'카페'].join(' ');
      }
      if (catKey === 'cafe') {
        if (st.includes('trendy')) return '한국인 인기 감성 카페 디저트';
        if (st.includes('local')) return '로컬 스페셜티 카페 베이커리';
        if (st.includes('family')) return '편안한 카페 베이커리 디저트';
        return '한국인 인기 감성 카페 베이커리';
      }
      if (catKey === 'food') {
        if (st.includes('trendy')) return '한국인 인기 핫플 로컬 맛집';
        if (st.includes('local')) return '현지인 노포 로컬 맛집';
        if (st.includes('family')) return '가족 아이와 가기 좋은 인기 맛집';
        return '한국인 인기 로컬 맛집';
      }
      return PLACES_CAT_SEARCH_HINT[catKey] || '인기 장소';
    }

    function buildOverseasCuisineQuery(key, locText, coords, cuisineKeyword, avoidTypes, isCafeCat = false, diningStyles = [], strictMenu = false) {
      const def = resolveCuisineDef(cuisineKeyword);
      const safeAvoid = avoidTypes.filter(t => !def || t !== def.googleType);
      const cat = isCafeCat ? 'cafe' : 'food';
      const styleWord=overseasDiningStyleKeyword(cat,diningStyles);
      const textQuery=[locText,cuisineKeyword,def?.en,styleWord].filter(Boolean).join(' ');
      return {
        key,
        mode: 'text',
        textQuery,
        includedType: isCafeCat ? 'cafe' : (def?.googleType && def.googleType !== 'dessert_shop' ? def.googleType : 'restaurant'),
        includedTypes: def?.isExactType ? [def.googleType] : (isCafeCat ? ['cafe', 'coffee_shop', 'bakery'] : ['restaurant']),
        excludedTypes: safeAvoid,
        minRating: 4.0,
        rankPreference: 'RELEVANCE',
        regionCode: 'KR',
        category: cat,
        maxDistanceM: 6000,
        fallbackToNearby: !!coords && (!strictMenu || !!def?.isExactType),
        lat: coords?.lat,
        lng: coords?.lng,
        radius: 3500,
        pageSize: 16
      };
    }

    function buildOverseasGeneralQuery(key, locText, coords, catKey, avoidTypes, pageSize = 15, diningStyles = []) {
      const nearbyTypesMap = {
        food: ['restaurant'],
        cafe: ['cafe', 'coffee_shop', 'bakery'],
        bar: ['bar', 'pub'],
        shopping: ['shopping_mall'],
        nature: ['tourist_attraction', 'park'],
        indoor: ['museum', 'art_gallery']
      };
      const textTypeMap = {
        food: 'restaurant',
        cafe: 'cafe',
        bar: 'bar',
        indoor: 'museum'
      };
      const incTypes = nearbyTypesMap[catKey];
      const safeAvoid = catKey === 'bar' ? [] : avoidTypes.filter(t => !(incTypes || []).includes(t));
      if (catKey === 'food' || catKey === 'cafe') {
        const kw = overseasDiningStyleKeyword(catKey, diningStyles);
        return {
          key,
          mode: 'text',
          textQuery: `${locText} ${kw}`,
          includedType: textTypeMap[catKey] || '',
          includedTypes: incTypes,
          excludedTypes: safeAvoid,
          minRating: 4.0,
          rankPreference: 'RELEVANCE',
          regionCode: 'KR',
          category: catKey,
          maxDistanceM: catKey === 'cafe' ? 3500 : 4500,
          fallbackToNearby: !!coords,
          lat: coords?.lat,
          lng: coords?.lng,
          radius: catKey === 'cafe' ? 1800 : 2500,
          pageSize
        };
      }
      if (coords && incTypes && (catKey === 'bar' || catKey === 'nature' || catKey === 'indoor')) {
        return {
          key,
          mode: 'nearby',
          lat: coords.lat,
          lng: coords.lng,
          radius: 3500,
          includedTypes: incTypes,
          excludedTypes: safeAvoid,
          rankPreference: 'POPULARITY',
          regionCode: 'KR',
          category: catKey,
          maxDistanceM: 7000,
          pageSize,
          textQuery: `${locText} ${PLACES_CAT_SEARCH_HINT[catKey] || '인기 장소'}`,
          includedType: textTypeMap[catKey] || '',
          minRating: 4.0
        };
      }
      return {
        key,
        mode: 'text',
        textQuery: `${locText} ${PLACES_CAT_SEARCH_HINT[catKey] || '인기 장소'}`,
        includedType: textTypeMap[catKey] || '',
        minRating: 4.0,
        rankPreference: 'RELEVANCE',
        regionCode: 'KR',
        category: catKey,
        maxDistanceM: 7000,
        lat: coords?.lat,
        lng: coords?.lng,
        radius: 3000,
        pageSize
      };
    }

    async function fetchPlacesDbBatch(queries) {
      if (!isProxyMode() || !Array.isArray(queries) || !queries.length) {
        return { ok: false, enabled: false, results: {}, cacheHits: 0, apiCalls: 0, quotaExhausted: false };
      }
      const results = {};
      const pending = [];
      const sharedQueries = new Map();
      let cacheHits = 0;

      for (const q of queries) {
        const key = String(q?.key || '').trim();
        const mode = q?.mode === 'nearby' ? 'nearby' : 'text';
        const textQuery = String(q?.textQuery || '').trim();
        const pageSize = Math.min(20, Math.max(5, Number(q?.pageSize || 15)));
        const lat = typeof q?.lat === 'number' && Number.isFinite(q.lat) ? q.lat : undefined;
        const lng = typeof q?.lng === 'number' && Number.isFinite(q.lng) ? q.lng : undefined;
        const radius = typeof q?.radius === 'number' && Number.isFinite(q.radius) ? q.radius : undefined;
        const includedType = typeof q?.includedType === 'string' && q.includedType ? q.includedType : undefined;
        const includedTypes = Array.isArray(q?.includedTypes) && q.includedTypes.length ? q.includedTypes : undefined;
        const excludedTypes = Array.isArray(q?.excludedTypes) && q.excludedTypes.length ? q.excludedTypes : undefined;
        const minRating = typeof q?.minRating === 'number' && q.minRating > 0 ? q.minRating : undefined;
        const rankPreference = typeof q?.rankPreference === 'string' ? q.rankPreference : undefined;
        const regionCode = typeof q?.regionCode === 'string' && q.regionCode ? q.regionCode : 'KR';
        const category = typeof q?.category === 'string' && q.category ? q.category : undefined;
        const maxDistanceM = typeof q?.maxDistanceM === 'number' && q.maxDistanceM > 0 ? q.maxDistanceM : undefined;
        const fallbackToNearby = q?.fallbackToNearby ? true : undefined;
        if (!key) continue;
        if (mode === 'text' && !textQuery) continue;
        if (mode === 'nearby' && (lat === undefined || lng === undefined) && !textQuery) continue;
        const memKey = [
          mode, textQuery.toLowerCase().replace(/\s+/g, ' '),
          lat !== undefined ? lat.toFixed(3) : '', lng !== undefined ? lng.toFixed(3) : '',
          radius || '', includedType || '', (includedTypes || []).join(','), (excludedTypes || []).join(','),
          minRating || '', rankPreference || '', pageSize, regionCode, category || '', maxDistanceM || '', fallbackToNearby ? '1' : '0'
        ].join('|');
        if(sharedQueries.has(memKey)){
          sharedQueries.get(memKey).aliases.push(key);
          continue;
        }
        if (sessionPlacesDbCache.has(memKey)) {
          results[key] = sessionPlacesDbCache.get(memKey);
          cacheHits++;
        } else {
          const payloadObj = { key, mode, textQuery, pageSize, regionCode };
          if (lat !== undefined) payloadObj.lat = lat;
          if (lng !== undefined) payloadObj.lng = lng;
          if (radius !== undefined) payloadObj.radius = radius;
          if (includedType) payloadObj.includedType = includedType;
          if (includedTypes) payloadObj.includedTypes = includedTypes;
          if (excludedTypes) payloadObj.excludedTypes = excludedTypes;
          if (minRating) payloadObj.minRating = minRating;
          if (rankPreference) payloadObj.rankPreference = rankPreference;
          if (category) payloadObj.category = category;
          if (maxDistanceM) payloadObj.maxDistanceM = maxDistanceM;
          if (fallbackToNearby) payloadObj.fallbackToNearby = true;
          const item={key,memKey,payloadObj,aliases:[]};
          sharedQueries.set(memKey,item);
          pending.push(item);
        }
      }

      let apiCalls = 0;
      let quotaExhausted = false;
      let enabled = !!proxyStatus.hasPlacesKey;
      let upstreamError = null;

      for (let i = 0; i < pending.length; i += 10) {
        // Cached results remain available even while fresh searches are paused.
        const slice = pending.slice(i, i + 10);
        try {
          const token = getValidGoogleAuthToken();
          const headers = { 'Content-Type': 'application/json' };
          if (token) headers.Authorization = 'Bearer ' + token;
          const res = await fetch(getProxyWorkerUrl() + '/api/places/search', {
            method: 'POST',
            headers,
            body: JSON.stringify({ queries: slice.map(item => item.payloadObj) })
          });
          const data = await res.json().catch(() => null);
          if (data?._yeogiMeta) applyProxyMeta(data._yeogiMeta);
          if (!res.ok) {
            if (res.status === 401) {
              clearStoredGoogleAuth();
              paintProxyUi();
              openGoogleLoginDialog();
              throw Error(data?.error?.message || '구글 로그인이 필요합니다.');
            }
            if (res.status === 403) {
              throw Error(data?.error?.message || '접근 권한이 없거나 최대 이용 인원을 초과했습니다.');
            }
            continue;
          }
          if (!data?.enabled) { enabled = false; break; }
          enabled = true;
          cacheHits += Number(data.cacheHits || 0);
          apiCalls += Number(data.apiCalls || 0);
          if(data.quotaExhausted){
            quotaExhausted=true;
            if(!window.lastWarning83||Date.now()-window.lastWarning83>60000){
              window.lastWarning83=Date.now();showToast('새 지도 검색이 제한돼 저장된 장소 중에서만 추천해요. 방문 전 영업시간을 확인해 주세요.');
            }
          }
          if (data.upstreamError) upstreamError = data.upstreamError;
          for (const item of slice) {
            const list = Array.isArray(data.results?.[item.key]) ? data.results[item.key] : [];
            results[item.key] = list;
            for(const alias of item.aliases)results[alias]=list;
            if (list.length) sessionPlacesDbCache.set(item.memKey, list);
          }
        } catch (err) {
          if (/로그인|권한|인원/.test(err.message || '')) throw err;
          console.warn('[Yeogi] Places DB batch fetch failed:', err);
        }
      }
      if (upstreamError) {
        console.warn('[Yeogi] Google Places upstream error:', upstreamError);
      }
      return { ok: enabled, enabled, results, cacheHits, apiCalls, quotaExhausted, upstreamError };
    }


    async function fetchDomesticDbBatch(queries) {
      if (!isProxyMode() || !Array.isArray(queries) || !queries.length) {
        return { ok: false, enabled: false, results: {}, cacheHits: 0, apiCalls: 0 };
      }
      const results = {};
      const pending = [];
      let cacheHits = 0;

      for (const q of queries) {
        const key = String(q?.key || '').trim();
        const location = String(q?.location || '').trim();
        const destination = String(q?.destination || '').trim();
        const categories = Array.isArray(q?.categories) && q.categories.length
          ? [...new Set(q.categories.map(c => String(c || '').trim()).filter(Boolean))].sort()
          : ['food', 'cafe'];
        const foodKeywords = Array.isArray(q?.foodKeywords)
          ? [...new Set(q.foodKeywords.map(k => String(k || '').trim()).filter(Boolean))].slice(0, 3)
          : [];
        const cafeKeywords = Array.isArray(q?.cafeKeywords)
          ? [...new Set(q.cafeKeywords.map(k => String(k || '').trim()).filter(Boolean))].slice(0, 2)
          : [];
        const diningStyles = Array.isArray(q?.diningStyles)
          ? [...new Set(q.diningStyles.map(s => String(s || '').trim().toLowerCase()).filter(Boolean))].sort()
          : [];
        const strictFoodOnly = !!q?.strictFoodOnly;
        const lat = typeof q?.lat === 'number' && Number.isFinite(q.lat) ? q.lat : undefined;
        const lng = typeof q?.lng === 'number' && Number.isFinite(q.lng) ? q.lng : undefined;
        if (!key || !location) continue;
        const memKey = `${destination}|${location.toLowerCase().replace(/\s+/g, ' ')}|${categories.join(',')}|${foodKeywords.join(',')}|${cafeKeywords.join(',')}|${diningStyles.join(',')}|${strictFoodOnly ? '1' : '0'}|${lat !== undefined ? lat.toFixed(2) : ''}|${lng !== undefined ? lng.toFixed(2) : ''}`;
        if (sessionDomesticDbCache.has(memKey)) {
          results[key] = sessionDomesticDbCache.get(memKey);
          cacheHits++;
        } else {
          pending.push({ key, location, destination, categories, foodKeywords, cafeKeywords, diningStyles, strictFoodOnly, lat, lng, memKey });
        }
      }

      let apiCalls = 0;
      let enabled = pending.length === 0 ? !!proxyStatus.hasDomesticDb : false;
      let upstreamError = null;

      for (let i = 0; i < pending.length; i += 8) {
        const slice = pending.slice(i, i + 8);
        try {
          const token = getValidGoogleAuthToken();
          const headers = { 'Content-Type': 'application/json' };
          if (token) headers.Authorization = 'Bearer ' + token;
          const res = await fetch(getProxyWorkerUrl() + '/api/places/domestic', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              queries: slice.map(({ key, location, destination, categories, foodKeywords, cafeKeywords, diningStyles, strictFoodOnly, lat, lng }) => ({ key, location, destination, categories, foodKeywords, cafeKeywords, diningStyles, strictFoodOnly, ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}) }))
            })
          });
          const data = await res.json().catch(() => null);
          if (data?._yeogiMeta) applyProxyMeta(data._yeogiMeta);
          if (!res.ok) {
            if (res.status === 401) {
              if (getValidGoogleAuthToken()) {
                clearStoredGoogleAuth();
                paintProxyUi();
              }
              upstreamError = { status: 401, message: data?.error?.message || 'Worker v59 배포 또는 구글 로그인이 필요합니다.' };
              enabled = false;
              break;
            }
            upstreamError = { status: res.status, message: data?.error?.message || `국내 DB 서버 응답 오류 (HTTP ${res.status})` };
            if (res.status === 403 || res.status === 404 || res.status === 429) {
              enabled = false;
              break;
            }
            continue;
          }
          if (!data?.enabled) {
            enabled = false;
            upstreamError = upstreamError || { status: 503, message: 'Cloudflare Worker에 KAKAO_REST_API_KEY 또는 TOUR_API_KEY가 설정되지 않았습니다.' };
            break;
          }
          enabled = true;
          cacheHits += Number(data.cacheHits || 0);
          apiCalls += Number(data.apiCalls || 0);
          if (data.upstreamError) upstreamError = data.upstreamError;
          for (const item of slice) {
            const list = Array.isArray(data.results?.[item.key]) ? data.results[item.key] : [];
            results[item.key] = list;
            if (list.length) sessionDomesticDbCache.set(item.memKey, list);
          }
        } catch (err) {
          if (/로그인|권한|인원/.test(err.message || '')) throw err;
          upstreamError = { status: 0, message: String(err?.message || '국내 DB 네트워크 연결 실패') };
          console.warn('[Yeogi] Domestic Places DB batch fetch failed:', err);
        }
      }
      if (upstreamError) {
        console.warn('[Yeogi] Domestic DB upstream error:', upstreamError);
      }
      return { ok: enabled, enabled, results, cacheHits, apiCalls, upstreamError };
    }

    function compactDbCatalog(dbPlaces, maxCount = 36, pidPrefix = 'P') {
      const seenIds = new Set();
      const ordered = [...(Array.isArray(dbPlaces) ? dbPlaces.filter(p => p && !p.isChain) : []), ...(Array.isArray(dbPlaces) ? dbPlaces.filter(p => p && p.isChain) : [])];
      const catalog = [];
      const byPid = new Map();
      const prefix = String(pidPrefix || 'P');
      for (const p of ordered) {
        if (!p || !p.id || !p.name || !p.mapsUri || seenIds.has(p.id)) continue;
        seenIds.add(p.id);
        const pid = prefix + catalog.length;
        byPid.set(pid, p);
        const entry = {
          pid,
          name: p.name,
          type: p.typeLabel || p.primaryType || '',
          addr: p.address || ''
        };
        if (p.source) entry.src = p.source;
        if (p.catHint) entry.cat = p.catHint;
        if (typeof p.popRank === 'number' && p.popRank > 0) entry.rank = p.popRank;
        if (typeof p.distanceM === 'number' && p.distanceM >= 0) entry.distM = p.distanceM;
        if (p.isChain) entry.chain = true;
        if (p.slotMatch) entry.must = true;
        if (p.prefMatch) entry.pref = true;
        catalog.push(entry);
        if (catalog.length >= maxCount) break;
      }
      return { catalog, byPid };
    }

    function hydrateDbPickedPlace(pick, byPid, catKey) {
      if (!pick || typeof pick !== 'object') return null;
      const rawPid = String(pick.pid ?? pick.id ?? '').trim();
      const normPid = /^\d+$/.test(rawPid) ? ('P' + rawPid) : rawPid.toUpperCase();
      let db = byPid.get(rawPid) || byPid.get(normPid);
      if (!db && typeof pick.name === 'string' && pick.name.trim()) {
        const nk = normalizeGroundKey(pick.name);
        if (nk) {
          for (const cand of byPid.values()) {
            if (normalizeGroundKey(cand.name) === nk) { db = cand; break; }
          }
        }
      }
      if (!db || (db.catHint && db.catHint !== catKey)) return null;
      const isDomesticDb = db.source === 'kakao' || db.source === 'tourapi';
      // 국내 실재 DB(카카오맵·한국관광공사)는 이미 공식 한글 상호이므로 AI가 임의로 상호/지점명을 바꾸지 못하게 원본 고정
      const koName = isDomesticDb ? db.name : (placeText(pick.name) || db.name);
      const areaKo = koWords(pick.areaKo) || koWords(db.address) || '';
      const out = {
        name: koName,
        localName: db.name,
        localArea: db.address || db.fullAddress || areaKo || db.name,
        areaKo,
        tag: catKey,
        known: true,
        placesVerified: true,
        groundedVerified: true,
        groundedMapsUri: db.mapsUri,
        groundedMapsTitle: db.name.slice(0, 140),
        groundedMapsPlaceId: String(db.id || '').slice(0, 160)
      };
      if (db.source) out.dbSource = String(db.source).slice(0, 20);
      if (db.primaryType) out.dbPrimaryType = String(db.primaryType).slice(0, 40);
      if (db.phone) out.phone = String(db.phone).slice(0, 40);
      if (typeof db.lat === 'number' && typeof db.lng === 'number') {
        out.lat = db.lat;
        out.lng = db.lng;
      }
      if (placeText(pick.cuisine)) out.cuisine = placeText(pick.cuisine).slice(0, 24);
      if (typeof pick.desc === 'string' && pick.desc.trim()) out.desc = pick.desc.trim().slice(0, 180);
      if (typeof pick.tip === 'string' && pick.tip.trim()) out.tip = pick.tip.trim().slice(0, 160);
      if (typeof pick.distance === 'string' && pick.distance.trim()) out.distance = pick.distance.trim().slice(0, 40);
      if (Array.isArray(pick.flags)) out.flags = pick.flags;
      return out;
    }


    function pickDirectVerifiedDomesticPlaces(rawPlaces, catKey, p, ev, existing, limit) {
      if (!Array.isArray(rawPlaces) || !rawPlaces.length || limit <= 0) return [];
      const infant = p.guests?.infant > 0 || /영유아\s*[1-9]/.test(p.guestText || '');
      const child = infant || p.guests?.child > 0 || /아동\s*[1-9]/.test(p.guestText || '') || /아이와/.test(p.themes || '');
      const isCafePlace = x => x.primaryType === 'CE7' || /카페|커피|디저트|베이커리|빵집|로스터|찻집|젤라또|도넛|와플|케이크|cafe|coffee|bakery/i.test((x.typeLabel || '') + ' ' + (x.name || ''));
      const isBarPlace = x => /술집|호프|주점|포차|이자카야|칵테일|와인바|펍|유흥/i.test((x.typeLabel || '') + ' ' + (x.name || ''));
      const filtered = rawPlaces.filter(x => {
        if (!x || !x.name || !x.mapsUri || excludedDining(x,p,catKey)) return false;
        if (catKey === 'cafe') return isCafePlace(x) && !(x.source === 'tourapi' && !isCafePlace(x));
        if (catKey === 'food') {
          if (isCafePlace(x)) return false;
          if (child && isBarPlace(x)) return false;
          if (p.foodAvoid && matchesFoodAvoid(x, p.foodAvoid)) return false;
          return x.catHint === 'food' || x.primaryType === 'FD6' || x.primaryType === 'tour_39' || !x.catHint;
        }
        return !x.catHint || x.catHint === catKey;
      });
      const pool = [...filtered.filter(x => !x.isChain), ...filtered.filter(x => x.isChain)];
      const hydrated = pool.map(db => ({
        name: db.name,
        localName: db.name,
        localArea: db.address || db.fullAddress || db.name,
        areaKo: koWords(db.address) || '',
        tag: catKey,
        known: true,
        placesVerified: true,
        groundedVerified: true,
        groundedMapsUri: db.mapsUri,
        groundedMapsTitle: db.name.slice(0, 140),
        groundedMapsPlaceId: String(db.id || '').slice(0, 160),
        dbSource: db.source ? String(db.source).slice(0, 20) : '',
        lat: typeof db.lat === 'number' ? db.lat : undefined,
        lng: typeof db.lng === 'number' ? db.lng : undefined,
        desc: db.typeLabel ? `${db.typeLabel.split('>').pop().trim()} · 실제 등록 매장입니다.` : '실제 등록된 현지 매장입니다.'
      }));
      return candidatePlaces(hydrated, p, catKey, ev, existing).slice(0, limit);
    }

    function normalizeCurateRows(parsed) {
      if (Array.isArray(parsed)) return parsed;
      if (!parsed || typeof parsed !== 'object') return [];
      const arr = parsed.items || parsed.slots || parsed.results || parsed.data?.items;
      if (Array.isArray(arr)) return arr;
      if (Array.isArray(parsed.food) || Array.isArray(parsed.cafe)) return [parsed];
      return [];
    }

    function normalizeCurateHubs(parsed) {
      if (Array.isArray(parsed)) return parsed;
      if (!parsed || typeof parsed !== 'object') return [];
      const arr = parsed.hubs || parsed.hubPlacesData || parsed.items || parsed.results;
      if (Array.isArray(arr)) return arr;
      if (parsed.categories && typeof parsed.categories === 'object') return [parsed];
      return [];
    }

    async function curateDbPlacesJson(key, prompt, ui, mode = 'international') {
      const raw = await guideRequest(key, prompt, 'curate', ui, mode);
      if (raw && typeof raw === 'object') return raw;
      const s = String(raw || '').trim();
      try { return JSON.parse(s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); } catch {}
      const f = s.indexOf('{'), l = s.lastIndexOf('}');
      if (f >= 0 && l > f) {
        try { return parseGuidePart(s.slice(f, l + 1)); } catch {}
      }
      throw responseIssue('선별 응답을 읽지 못했어요.');
    }


    // =========================================================================
    // 0c. 구글 계정 기반 D1 클라우드 자동 동기화 엔진 (v55)
    // =========================================================================

    const sessionPlaceDetailCache = new Map();

    const detailRequests = new Map();
    function detailCacheKey(pid, type) {
      return JSON.stringify([activeLibrary,accountName(),pid,/^(tour|kakao):/.test(pid)?type||'':'']);
    }
    async function fetchPlaceDetailOnDemand(placeId, primaryType = '') {
      const key=detailCacheKey(String(placeId||'').trim(),primaryType);
      if (!detailRequests.has(key)) {
        detailRequests.set(key, requestPlaceDetail(placeId,primaryType,key).finally(()=>detailRequests.delete(key)));
      }
      return detailRequests.get(key);
    }
    async function requestPlaceDetail(placeId, primaryType, cacheKey) {
      const pid = String(placeId || '').trim();
      if (!pid || !isProxyMode()) return { ok: false, message: '중계 서버 연결이 필요합니다.' };
      if (sessionPlaceDetailCache.has(cacheKey)) {
        return { ok: true, cached: true, detail: sessionPlaceDetailCache.get(cacheKey) };
      }
      const headers = { 'Content-Type': 'application/json' };
      const token = typeof getValidGoogleAuthToken === 'function' ? getValidGoogleAuthToken() : '';
      if (token) headers.Authorization = 'Bearer ' + token;
      try {
        const res = await fetch(getProxyWorkerUrl() + '/api/places/detail', {
          method: 'POST',
          headers,
          body: JSON.stringify({ placeId: pid, primaryType: String(primaryType || '') })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          return { ok: false, status: res.status, message: data?.error?.message || '상세 정보를 불러오지 못했어요.' };
        }
        if (!data.detail) return {ok:false,message:'상세 정보가 비어 있어요. 다시 시도해 주세요.'};
        if (data.cached) delete data.detail.openNow;
        if (!data.detail.linkOnly) {
          const snapshot={...data.detail};
          delete snapshot.openNow;
          sessionPlaceDetailCache.set(cacheKey,snapshot);
        }
        return { ok: true, cached: !!data.cached, detail: data.detail };
      } catch (err) {
        return { ok: false, message: String(err?.message || '네트워크 오류가 발생했어요.') };
      }
    }
