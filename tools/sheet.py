import sys;from PIL import Image
o,l=sys.argv[1],sys.argv[2:];im=Image.new('RGB',(1920,540*((len(l)+1)//2)))
for i,n in enumerate(l): im.paste(Image.open(f'.shots/{n}.jpg').resize((960,540)),((i%2)*960,(i//2)*540))
im.save(f'.shots/_{o}.jpg',quality=85)
