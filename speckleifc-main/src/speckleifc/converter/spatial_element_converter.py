from typing import List, cast

from ifcopenshell.entity_instance import entity_instance
from specklepy.objects.base import Base

from speckleifc.specklepy_compat import DataObject, Collection
from speckleifc.property_extraction import extract_properties


def spatial_element_to_speckle(
    display_value: List[Base],
    step_element: entity_instance,
    relational_children: List[Base],
) -> Collection:
    direct_geometry = _convert_as_data_object(display_value, step_element)
    all_children = [direct_geometry] + relational_children

    guid = cast(str, step_element.GlobalId)
    name = cast(str, step_element.Name or step_element.LongName or guid)

    data_object = Collection(applicationId=guid, name=name, elements=all_children)
    data_object["ifcType"] = step_element.is_a()

    return data_object


def _convert_as_data_object(
    display_value: List[Base], step_element: entity_instance
) -> DataObject:
    guid = cast(str, step_element.GlobalId)
    name = cast(str, step_element.Name or step_element.LongName or guid)
    data_object = DataObject(
        applicationId=guid,
        properties=extract_properties(step_element),
        name=name,
        displayValue=display_value,
    )

    data_object["ifcType"] = step_element.is_a()

    return data_object
