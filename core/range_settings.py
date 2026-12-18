"""Display-only LiDAR range circles; independent of QA distance rules."""
import math


def validate_radii(value):
    if not isinstance(value,list) or len(value)>100:
        raise ValueError('Danh sách vòng phạm vi không hợp lệ (tối đa 100 vòng).')
    if any(isinstance(radius,bool) or not isinstance(radius,(int,float))
           or not math.isfinite(radius) or not 0<radius<=100000 for radius in value):
        raise ValueError('Bán kính phải lớn hơn 0 và không quá 100000 m.')
    if len(set(value))!=len(value):
        raise ValueError('Bán kính các vòng không được trùng nhau.')
    return list(value)
