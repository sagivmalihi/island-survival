using System.IO;
using Island.Simulation;
using Island.World;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace Island.Tests
{
    public class SceneryChecks
    {
        const string Coast = "Assets/Island/Resources/Coast/";

        [Test]
        public void ChartRetainsDepthUnderTheBridgeAndContactsAtPiersAndFalls()
        {
            var path = Coast + "Shallows.png";
            var settings = (TextureImporter)AssetImporter.GetAtPath(path);
            Assert.That(settings.sRGBTexture || settings.mipmapEnabled, Is.False);
            Assert.That(settings.textureCompression, Is.EqualTo(TextureImporterCompression.Uncompressed));
            // The runtime image stays GPU-only. Decode the exact offline input.
            var map = new Texture2D(2,2,TextureFormat.RGBA32,false,true);
            try
            {
                Assert.IsTrue(map.LoadImage(File.ReadAllBytes(path)));
                Color Read(float x, float z) =>
                    map.GetPixelBilinear(.5f+x/Lagoon.ChartSpan,.5f+z/Lagoon.ChartSpan);
                float Decode(Color c) => (256*c.r+c.g)*(4f/257)-.25f;
                Assert.That(map.width, Is.EqualTo(Lagoon.ChartSpan * 8), "eight depth samples per metre");
                for (int x = -(int)Forest.Radius + 4; x <= Forest.Radius - 4; x++)
                {
                    var p = new Point(x, Forest.StreamZ(x));
                    float depth = Surface.SeaLevel - Surface.Ground(p);
                    Assert.That(Decode(Read(p.x,p.z)),Is.EqualTo(depth).Within(.004f));
                }
                Assert.That(Decode(Read(0, Forest.Start.z)), Is.Negative);
                Assert.That(Decode(Read(0, 54)), Is.Negative, "the former open ocean is now land");
                Assert.That(Decode(Read(0, Forest.Radius + 23)), Is.GreaterThan(3));
                Assert.That(Read(0, Forest.BridgeZ).b, Is.LessThan(.03f));
                for (int k = -1; k <= 1; k++)
                {
                    float z = Forest.BridgeZ + k*Bridge.PostStep;
                    Assert.That(Read(Forest.BridgeHalfWidth, z).b, Is.GreaterThan(.93f));
                    Assert.That(Read(-Forest.BridgeHalfWidth, z).b, Is.GreaterThan(.93f));
                }
                int cascades = 0;
                Horizon.Chart((p, radius, isFall) =>
                {
                    if (!isFall) return;
                    Assert.That(Read(p.x,p.z).a,Is.GreaterThan(.93f));
                    cascades++;
                });
                Assert.That(cascades, Is.GreaterThan(3));
            }
            finally { Object.DestroyImmediate(map); }
        }

        [Test]
        public void MobileHasSixFacesAndFilteredLevelsAtEachReflectionPosition()
        {
            for (int i = 0; i < Lagoon.ReflectionCount; i++)
            {
                var cube = Resources.Load<Cubemap>("Coast/Reach" + i);
                Assert.IsNotNull(cube);
                Assert.That(cube.width, Is.EqualTo(256));
                Assert.That(cube.mipmapCount, Is.GreaterThanOrEqualTo(8));
                Assert.IsFalse(cube.isReadable);
                var point = Surface.Project(Lagoon.ReflectionPosition(i));
                Assert.That(Surface.Ground(point),Is.LessThan(Surface.SeaLevel));
            }
        }

        [Test]
        public void AReflectionRequiresWaterCloseEnoughInTheCameraView()
        {
            Assert.That(LayerMask.LayerToName(Lagoon.Layer), Is.EqualTo("Water"));
            Assert.That(LayerMask.LayerToName(Meadow.DetailLayer), Is.EqualTo("Ground detail"));
            var inland = Quaternion.Euler(11,7,0);
            var shore = new Vector3(-.98f, 2.46f, 3.75f - Forest.Radius);
            const float aspect = 4f/3;
            Assert.That(Lagoon.ReflectionWeight(shore,inland,50,aspect), Is.Zero, "toward trail");
            Assert.That(Lagoon.ReflectionWeight(shore,Quaternion.Euler(11,180,0),50,aspect),
                Is.GreaterThan(.98f), "toward sea");
            Assert.That(Lagoon.ReflectionWeight(new Vector3(.34f,2.49f,-13.7f),inland,50,aspect),
                Is.GreaterThan(.98f), "toward bridge");
            Assert.That(Lagoon.ReflectionWeight(new Vector3(-7,2,12),Quaternion.Euler(-37,0,0),52,aspect),
                Is.Zero, "canopy");
            Assert.That(Lagoon.ReflectionWeight(Vector3.down,inland,50,aspect), Is.Zero, "below water");
        }

        [Test]
        public void OnlyColourScansUseSrgb()
        {
            foreach (string name in new[] { "bark_brown_02", "rough_wood", "rocky_terrain_03", "river_small_rocks",
                "grass_path_2", "coast_sand_01" })
            {
                var colour = (TextureImporter)AssetImporter.GetAtPath(Coast + name + "_diff_1k.jpg");
                var normal = (TextureImporter)AssetImporter.GetAtPath(Coast + name + "_nor_gl_1k.jpg");
                Assert.IsTrue(colour.sRGBTexture && colour.mipmapEnabled, name);
                Assert.IsTrue(!normal.sRGBTexture && normal.mipmapEnabled, name);
                Assert.That(normal.textureType, Is.EqualTo(TextureImporterType.Default), name);
            }
            foreach (var key in new[] { "BranchAtlas", "Coast/Turf", "Coast/Waves", "Coast/CloudNoise", "Coast/Cumulus" })
            {
                var texture = Resources.Load<Texture2D>(key);
                Assert.IsNotNull(texture, key);
                Assert.IsFalse(texture.isReadable || texture.isDataSRGB, key);
                Assert.That(texture.mipmapCount,Is.GreaterThanOrEqualTo(8),key);
            }
        }
    }
}
