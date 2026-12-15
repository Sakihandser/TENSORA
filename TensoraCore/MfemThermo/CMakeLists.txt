cmake_minimum_required(VERSION 3.20)
project(mfem_thermo CXX)

# MFEM is built from the unmodified mfem-4.10 source (see scripts/build-mfem-thermo.ps1).
find_package(mfem REQUIRED NAMES MFEM)
add_executable(mfem_thermo mfem_thermo.cpp)
target_link_libraries(mfem_thermo PRIVATE mfem)
target_include_directories(mfem_thermo PRIVATE ${MFEM_INCLUDE_DIRS})
