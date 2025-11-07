from typing import List, cast

from ifcopenshell.entity_instance import entity_instance
from specklepy.objects.base import Base

from speckleifc.specklepy_compat import DataObject
from speckleifc.property_extraction import extract_properties


def data_object_to_speckle(
    display_value: List[Base],
    step_element: entity_instance,
    children: List[Base],
) -> DataObject:
    guid = cast(str, step_element.GlobalId)
    name = cast(str, step_element.Name or guid)

    data_object = DataObject(
        applicationId=guid,
        properties=extract_properties(step_element),
        name=name or guid,
        displayValue=display_value,
    )

    data_object["@elements"] = children
    data_object["ifcType"] = step_element.is_a()

    return data_object
