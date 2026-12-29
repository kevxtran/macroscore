"""Builds foods.json from USDA National Nutrient Database SR28 (public domain).
Usage: python3 build_foods.py <dir with ABBREV.txt and FOOD_DES.txt>"""
import sys, re, json, os
D = sys.argv[1]
rd = lambda f: [[x.strip('~') for x in l.rstrip('\r\n').split('^')] for l in open(os.path.join(D, f), encoding='latin-1')]
# columns: id, name, kcal, protein, carbs, fat, fibre, sugar, sat fat, sodium mg, potassium mg, calcium mg, iron mg, vit C mg, vit D ug, portions, common rank
des = {r[0]: r for r in rd('FOOD_DES.txt')}
# NDB id (or exact USDA description) -> plain name; optional extra portion
C = '''01123|Egg, whole, raw
01131|Egg, poached
01128|Egg, fried
01132|Eggs, scrambled
Egg, whole, cooked, hard-boiled|Egg, hard-boiled|50|1 large
01124|Egg white, raw
05064|Chicken breast, roasted, no skin
Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw|Chicken breast, raw, no skin
05098|Chicken thigh, roasted, no skin
05096|Chicken thigh, raw, no skin
05711|Turkey breast, roasted
23557|Ground beef, 95% lean, raw
23562|Ground beef, 90% lean, raw
23572|Ground beef, 80% lean, raw
23573|Ground beef, 80% lean, cooked patty
13454|Sirloin steak, lean, broiled
10061|Pork tenderloin, roasted
10862|Bacon, pan-fried
15237|Salmon, farmed, cooked
15236|Salmon, farmed, raw
Fish, tuna, light, canned in water, drained solids|Tuna, canned in water, drained
15262|Tilapia, cooked
15016|Cod, cooked
15271|Shrimp, cooked
16114|Tempeh
Tofu, raw, firm, prepared with calcium sulfate|Tofu, firm
01077|Milk, whole
01079|Milk, 2%
01082|Milk, 1%
01085|Milk, skim
01256|Greek yogurt, plain, nonfat
01287|Greek yogurt, plain, low-fat
01293|Greek yogurt, plain, whole milk
Yogurt, plain, whole milk, 8 grams protein per 8 ounce|Yogurt, plain, whole milk
01009|Cheddar cheese
01019|Feta cheese
01017|Cream cheese
01033|Parmesan cheese
Cheese, mozzarella, whole milk|Mozzarella cheese
Cheese, cottage, lowfat, 2% milkfat|Cottage cheese, 2%
01001|Butter, salted
04053|Olive oil
04582|Canola oil
04047|Coconut oil
Rice, white, long-grain, regular, enriched, cooked|White rice, cooked
20037|Brown rice, cooked
Rice, white, long-grain, regular, raw, enriched|White rice, dry
Pasta, cooked, enriched, without added salt|Pasta, cooked
Pasta, dry, enriched|Pasta, dry
20125|Whole-wheat pasta, cooked
20137|Quinoa, cooked
20029|Couscous, cooked
Bread, white, commercially prepared (includes soft bread crumbs)|White bread
Bread, whole-wheat, commercially prepared|Whole-wheat bread
18060|Rye bread
18041|Pita bread, white
18364|Flour tortilla
18363|Corn tortilla
18001|Bagel, plain
08120|Rolled oats, dry
08121|Oatmeal, cooked with water
Potatoes, baked, flesh and skin, without salt|Potato, baked with skin
Potatoes, boiled, cooked without skin, flesh, without salt|Potato, boiled, peeled
11508|Sweet potato, baked
Beans, black, mature seeds, cooked, boiled, without salt|Black beans, cooked
Beans, kidney, red, mature seeds, cooked, boiled, without salt|Kidney beans, cooked
Lentils, mature seeds, cooked, boiled, without salt|Lentils, cooked
Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt|Chickpeas, cooked
16098|Peanut butter, smooth
12061|Almonds
12087|Cashews, raw
12155|Walnuts
16090|Peanuts, dry-roasted, salted
12006|Chia seeds
12220|Flaxseed
16158|Hummus
09040|Banana|118|1 medium
Apples, raw, with skin|Apple, with skin|182|1 medium
Oranges, raw, all commercial varieties|Orange|131|1 medium
Strawberries, raw|Strawberries
09050|Blueberries
Raspberries, raw|Raspberries
Grapes, red or green (European type, such as Thompson seedless), raw|Grapes
09176|Mango
09252|Pear|178|1 medium
Pineapple, raw, all varieties|Pineapple
09326|Watermelon
Peaches, yellow, raw|Peach|150|1 medium
Avocados, raw, all commercial varieties|Avocado|100|half, about
Broccoli, raw|Broccoli, raw
Broccoli, cooked, boiled, drained, without salt|Broccoli, cooked
Spinach, raw|Spinach, raw
11124|Carrots, raw
11282|Onion, raw
Cucumber, with peel, raw|Cucumber
Mushrooms, white, raw|Mushrooms, white, raw
Cauliflower, raw|Cauliflower, raw
11233|Kale, raw
Tomatoes, red, ripe, raw, year round average|Tomato, raw|123|1 medium
11821|Red bell pepper, raw
19296|Honey
19335|Sugar, white
04025|Mayonnaise
04639|Ranch dressing
11935|Ketchup
02046|Mustard, yellow
16123|Soy sauce
Beverages, coffee, brewed, prepared with tap water|Coffee, black
14148|Cola
09206|Orange juice
14003|Beer, regular
14006|Beer, light
14096|Red wine
14106|White wine
19904|Dark chocolate, 70-85%
19120|Milk chocolate
19095|Vanilla ice cream
19411|Potato chips, salted
19034|Popcorn, air-popped
21107|Hamburger, single, plain
21138|French fries, fast food
21224|Cheese pizza, frozen, cooked
19015|Granola bar, plain
18239|Croissant, butter
14066|Whey protein powder'''
byname = {r[2]: k for k, r in des.items()}
common = {}
for i, l in enumerate(C.split('\n')):
    p = l.split('|'); k = p[0] if p[0] in des else byname.get(p[0])
    if not k: print('MISSING', p[0]); continue
    common[k] = (i, p[1], p[2:])
def n(s, d=1):
    v = round(float(s), d) if s else 0
    return int(v) if v == int(v) else v
clean = lambda s: re.sub(r'\s+', ' ', s).replace(' ,', ',').strip()
def portion(w, t):
    t = clean(t)
    t = re.sub(r'^\.(\d+)', lambda m: {'5':'1/2','25':'1/4','333':'1/3','75':'3/4'}.get(m[1], '0.' + m[1]), t)
    return [n(w), re.sub(r'\btablespoon\b', 'tbsp', t)]
out = []
for a in rd('ABBREV.txt'):
    d = des.get(a[0])
    if not d or d[1] == '0300' or not a[3]: continue
    c = common.get(a[0]); ps = []
    if c and c[2]: ps.append([n(c[2][0]), c[2][1]])
    for w, t in ((48, 49), (50, 51)):
        if a[w] and a[t] and float(a[w]) > 0:
            q = portion(a[w], a[t])
            if q[1] not in ('1 oz', '1 lb') and q[0]: ps.append(q)
    out.append([a[0], c[1] if c else clean(d[2]), n(a[3], 0), n(a[4]), n(a[7]), n(a[5]), n(a[8]), n(a[9]), n(a[44]),
                n(a[15], 0), n(a[14], 0), n(a[10], 0), n(a[11]), n(a[20]), n(a[41]), ps, c[0] + 1 if c else 0])
out.sort(key=lambda r: (r[16] or 999, r[1]))
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'foods.json')
open(p, 'w').write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in out) + '\n]')
print(len(out), os.path.getsize(p), sum(1 for r in out if r[16]))
